"use server";

import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { syncVariantProductStock, variantLogNote } from "@/services/stock";
import { stockAdjustSchema, type StockAdjustInput } from "@/validations/admin";
import { fail, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

export async function adjustStockAction(input: StockAdjustInput): Promise<AdminResult<{ newStock: number }>> {
  const me = await requirePermission("inventory.edit");
  const parsed = stockAdjustSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;

  try {
    const newStock = await db.$transaction(async (tx) => {
      // Row lock: serialises concurrent adjustments/checkouts on this product so
      // previousStock/newStock in the log can never be computed from a stale read.
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${d.productId} FOR UPDATE`;
      const p = await tx.product.findUnique({
        where: { id: d.productId },
        select: { stock: true, variants: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, stock: true } } },
      });
      if (!p) throw new Error("NOT_FOUND");

      // Products with variants are sold per variant: the storefront and checkout read the variant's stock,
      // so the adjustment goes there and Product.stock is re-totalled.
      if (p.variants.length > 0) {
        const v = d.variantId ? p.variants.find((x) => x.id === d.variantId) : p.variants.length === 1 ? p.variants[0] : undefined;
        if (!v) throw new Error("VARIANT");
        await tx.$queryRaw`SELECT id FROM "ProductVariant" WHERE id = ${v.id} FOR UPDATE`;
        const current = (await tx.productVariant.findUniqueOrThrow({ where: { id: v.id }, select: { stock: true } })).stock;
        const target = d.mode === "set" ? d.quantity : current + d.quantity;
        if (target < 0) throw new Error("NEGATIVE");
        await tx.productVariant.update({ where: { id: v.id }, data: { stock: target } });
        await syncVariantProductStock(tx, d.productId);
        await tx.inventoryLog.create({
          data: { productId: d.productId, change: target - current, previousStock: current, newStock: target, reason: d.reason, note: variantLogNote(v.title, d.note), userId: me.id },
        });
        await audit({ action: "STOCK_ADJUST", actor: me, entity: "Product", entityId: d.productId, summary: `Variant stock ${current} to ${target} (${d.reason})`, data: { variantId: v.id, stockFrom: current, stockTo: target, reason: d.reason } }, tx);
        return target;
      }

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
      await audit({ action: "STOCK_ADJUST", actor: me, entity: "Product", entityId: d.productId, summary: `Stock ${p.stock} to ${target} (${d.reason})`, data: { stockFrom: p.stock, stockTo: target, reason: d.reason } }, tx);
      return target;
    });
    revalidateAdmin("/admin", "/admin/inventory", "/admin/products", `/admin/products/${d.productId}`);
    revalidateStore();
    return { ok: true, data: { newStock } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "NEGATIVE") return fail("Stock cannot go below 0.", { quantity: ["This would take stock below 0"] });
    if (msg === "NOT_FOUND") return fail("Product not found.");
    if (msg === "VARIANT") return fail("Choose which variant to adjust.", { variantId: ["Choose a variant"] });
    await reportUnexpected("adjustStockAction", e);
    return fail("Could not adjust stock.");
  }
}
