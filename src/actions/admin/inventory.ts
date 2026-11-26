"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { stockAdjustSchema, type StockAdjustInput } from "@/validations/admin";
import { fail, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

export async function adjustStockAction(input: StockAdjustInput): Promise<AdminResult<{ newStock: number }>> {
  const me = await requireRole(["ADMIN", "STAFF"]);
  const parsed = stockAdjustSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;

  try {
    const newStock = await db.$transaction(async (tx) => {
      // Row lock: serialises concurrent adjustments/checkouts on this product so
      // previousStock/newStock in the log can never be computed from a stale read.
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${d.productId} FOR UPDATE`;
      const p = await tx.product.findUnique({ where: { id: d.productId }, select: { stock: true } });
      if (!p) throw new Error("NOT_FOUND");
      const target = d.mode === "set" ? d.quantity : p.stock + d.quantity;
      if (target < 0) throw new Error("NEGATIVE");
      await tx.product.update({ where: { id: d.productId }, data: { stock: target } });
      await tx.inventoryLog.create({
        data: {
          productId: d.productId,
          change: target - p.stock,
          previousStock: p.stock,
          newStock: target,
          reason: d.reason,
          note: nn(d.note),
          userId: me.id,
        },
      });
      return target;
    });
    revalidateAdmin("/admin", "/admin/inventory", "/admin/products");
    revalidateStore();
    return { ok: true, data: { newStock } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "NEGATIVE") return fail("Stock cannot go below 0.", { quantity: ["This would take stock below 0"] });
    if (msg === "NOT_FOUND") return fail("Product not found.");
    return fail("Could not adjust stock.");
  }
}
