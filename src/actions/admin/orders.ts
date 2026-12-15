"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { syncVariantProductStock, variantLogNote } from "@/services/stock";
import { orderStatusSchema } from "@/validations/admin";
import { fail, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

export async function updateOrderStatusAction(input: { orderId: string; status: string }): Promise<AdminResult> {
  const me = await requireRole(["ADMIN", "STAFF"]);
  const parsed = orderStatusSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { orderId, status } = parsed.data;

  try {
    const result = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order) return "NOT_FOUND" as const;
      if (order.status === status) return "SAME" as const;
      if (order.status === "CANCELLED") return "LOCKED" as const;

      if (status === "CANCELLED") {
        for (const item of order.items) {
          if (!item.productId) continue;
          const p = await tx.product.findUnique({ where: { id: item.productId }, select: { stock: true } });
          if (!p) continue;
          const note = `Order ${order.orderNumber} cancelled`;
          // a line bought as a variant goes back to that variant (what the storefront sells from)
          const v = item.variantId ? await tx.productVariant.findUnique({ where: { id: item.variantId }, select: { id: true, title: true, stock: true } }) : null;
          if (v) {
            await tx.productVariant.update({ where: { id: v.id }, data: { stock: { increment: item.quantity } } });
            await syncVariantProductStock(tx, item.productId);
            await tx.inventoryLog.create({
              data: { productId: item.productId, change: item.quantity, previousStock: v.stock, newStock: v.stock + item.quantity, reason: "CANCELLATION", note: variantLogNote(v.title, note), userId: me.id, orderId: order.id },
            });
            continue;
          }
          const newStock = p.stock + item.quantity;
          await tx.product.update({ where: { id: item.productId }, data: { stock: newStock } });
          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              change: item.quantity,
              previousStock: p.stock,
              newStock,
              reason: "CANCELLATION",
              note,
              userId: me.id,
              orderId: order.id,
            },
          });
        }
      }
      await tx.order.update({ where: { id: orderId }, data: { status } });
      return "OK" as const;
    });

    if (result === "NOT_FOUND") return fail("Order not found.");
    if (result === "LOCKED") return fail("A cancelled order cannot be reopened — its stock has already been returned to inventory.");
    if (result === "SAME") return { ok: true };
  } catch {
    return fail("Could not update the order status.");
  }
  revalidateAdmin("/admin", "/admin/orders", `/admin/orders/${orderId}`, "/admin/inventory", "/admin/customers");
  revalidateStore();
  return { ok: true };
}
