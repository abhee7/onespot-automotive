"use server";

import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { recentlyAuthenticated, requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { deliveredAtChange } from "@/lib/complaints/rules";
import { syncVariantProductStock, variantLogNote } from "@/services/stock";
import { ORDER_TRANSITIONS, PAYMENT_TRANSITIONS, RESTOCKING_STATUSES, UNSOLD_ORDER_STATUSES, isPaymentReversal, isRefundChange, orderStatusSchema, paymentStatusSchema } from "@/validations/admin";
import { fail, needsReauth, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const CHANGED = "This order was changed by someone else a moment ago, so nothing was saved. Refresh the page and try again.";

export async function updateOrderStatusAction(input: { orderId: string; status: string }): Promise<AdminResult> {
  const me = await requirePermission("orders.update");
  const parsed = orderStatusSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { orderId, status } = parsed.data;

  try {
    const result = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order) return "NOT_FOUND" as const;
      if (order.status === status) return "SAME" as const;
      if (ORDER_TRANSITIONS[order.status].length === 0) return "LOCKED" as const;
      if (!ORDER_TRANSITIONS[order.status].includes(status)) return (order.status === "SHIPPED" || order.status === "DELIVERED") && status === "CANCELLED" ? ("SHIPPED_CANCEL" as const) : ("NOT_ALLOWED" as const);

      // Claim the change first: of two requests that read the same status only one still matches here (the other waits
      // for the row, then counts 0), so stock can never be returned twice.
      const claimed = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data: { status, ...deliveredAtChange(order, status) } });
      if (claimed.count !== 1) {
        const now = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
        if (!now) return "NOT_FOUND" as const;
        return now.status === status ? ("SAME" as const) : ("CHANGED" as const);
      }

      if (RESTOCKING_STATUSES.includes(status)) {
        const returned = status === "RETURNED";
        const note = `Order ${order.orderNumber} ${returned ? "returned" : "cancelled"}`;
        for (const item of order.items) {
          if (!item.productId) continue;
          // the sale did not happen after all, so it no longer counts towards best-sellers (never below 0)
          await tx.product.updateMany({ where: { id: item.productId, salesCount: { gte: item.quantity } }, data: { salesCount: { decrement: item.quantity } } });
          if (item.suppliedToOrder) continue; // supplied to order: no stock was taken
          const log = { productId: item.productId, change: item.quantity, reason: returned ? ("RETURN" as const) : ("CANCELLATION" as const), userId: me.id, orderId: order.id };
          // atomic increments; the log is worked back from the stored result, so a sale in between is neither lost nor misreported
          const back = { stock: { increment: item.quantity } };
          if (item.variantId) {
            // a line bought as a variant goes back to that variant (what the storefront sells from)
            const v = await tx.productVariant.update({ where: { id: item.variantId }, data: back, select: { title: true, stock: true } });
            await syncVariantProductStock(tx, item.productId);
            await tx.inventoryLog.create({ data: { ...log, previousStock: v.stock - item.quantity, newStock: v.stock, note: variantLogNote(v.title, note) } });
          } else {
            const p = await tx.product.update({ where: { id: item.productId }, data: back, select: { stock: true } });
            await tx.inventoryLog.create({ data: { ...log, previousStock: p.stock - item.quantity, newStock: p.stock, note } });
          }
        }
      }
      await audit(
        { action: "ORDER_STATUS", actor: me, entity: "Order", entityId: orderId, summary: `Order ${order.orderNumber}: ${order.status} to ${status}`, data: { from: order.status, to: status } },
        tx,
      );
      return "OK" as const;
    });

    if (result === "NOT_FOUND") return fail("Order not found.");
    if (result === "LOCKED") return fail("A cancelled or returned order cannot be reopened — its stock has already been returned to inventory.");
    if (result === "SHIPPED_CANCEL")
      return fail("A shipped order can no longer be cancelled: the goods have left the shop. Mark it Returned once they come back, and the stock is returned then.");
    if (result === "NOT_ALLOWED") return fail("An order cannot move to that status. Once shipped, an order can only be marked delivered or returned.");
    if (result === "CHANGED") return fail(CHANGED);
    if (result === "SAME") return { ok: true };
  } catch (e) {
    await reportUnexpected("updateOrderStatusAction", e);
    return fail("Could not update the order status.");
  }
  revalidateAdmin("/admin", "/admin/orders", `/admin/orders/${orderId}`, "/admin/inventory", "/admin/customers");
  revalidateStore();
  return { ok: true };
}

/**
 * Records a payment arranged outside the site. Takes no money itself, and demo orders are refused.
 * A refund, or undoing one, needs payments.refund and a fresh confirmation of who is signed in (`reauth: true`).
 */
export async function updatePaymentStatusAction(input: { orderId: string; paymentStatus: string }): Promise<AdminResult> {
  const pre = paymentStatusSchema.safeParse(input);
  const me = await requirePermission(pre.success && pre.data.paymentStatus === "REFUNDED" ? "payments.refund" : "payments.record");
  if (!pre.success) return zodFail(pre.error);
  const { orderId, paymentStatus } = pre.data;
  if (paymentStatus === "REFUNDED" && !(await recentlyAuthenticated())) return needsReauth();
  try {
    const result = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId }, select: { orderNumber: true, isDemo: true, status: true, paymentStatus: true } });
      if (!order || order.isDemo) return "NOT_FOUND" as const;
      const from = order.paymentStatus;
      if (from === paymentStatus) return "SAME" as const;
      if (!PAYMENT_TRANSITIONS[from]?.includes(paymentStatus)) return paymentStatus === "REFUNDED" ? ("NOT_PAID" as const) : ("NOT_ALLOWED" as const);
      if (paymentStatus === "PAID" && (UNSOLD_ORDER_STATUSES as readonly string[]).includes(order.status)) return "CANCELLED" as const;
      if (isRefundChange(from, paymentStatus)) {
        if (!can(me.role, "payments.refund")) return "DENIED" as const;
        if (paymentStatus !== "REFUNDED" && !(await recentlyAuthenticated())) return "REAUTH" as const;
      }
      // taking back a recorded payment hides money that was received: confirm who is signed in, as for a refund
      if (isPaymentReversal(from, paymentStatus) && !(await recentlyAuthenticated())) return "REAUTH" as const;
      const { count } = await tx.order.updateMany({ where: { id: orderId, isDemo: false, paymentStatus: from }, data: { paymentStatus } });
      if (count !== 1) return "CHANGED" as const;
      await audit(
        {
          action: paymentStatus === "REFUNDED" ? "ORDER_REFUND" : "ORDER_PAYMENT",
          actor: me,
          severity: isRefundChange(from, paymentStatus) || isPaymentReversal(from, paymentStatus) ? "WARNING" : "INFO",
          entity: "Order",
          entityId: orderId,
          summary: `Order ${order.orderNumber}: payment ${from} to ${paymentStatus}`,
          data: { from, to: paymentStatus },
        },
        tx,
      );
      return "OK" as const;
    });
    if (result === "NOT_FOUND") return fail("Order not found, or it is a demo order without a payment.");
    if (result === "NOT_PAID") return fail("Only a paid order can be refunded.");
    if (result === "NOT_ALLOWED") return fail("The payment cannot be changed that way.");
    if (result === "CANCELLED") return fail("A cancelled or returned order cannot be marked as paid. Record a refund instead if money came back.");
    if (result === "DENIED") return fail("Your account cannot change a refunded payment.");
    if (result === "REAUTH") return needsReauth();
    if (result === "CHANGED") return fail(CHANGED);
  } catch (e) {
    await reportUnexpected("updatePaymentStatusAction", e);
    return fail("Could not update the payment.");
  }
  revalidateAdmin("/admin", "/admin/orders", `/admin/orders/${orderId}`);
  return { ok: true };
}
