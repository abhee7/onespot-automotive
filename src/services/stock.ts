import type { Prisma } from "@/generated/prisma/client";

/**
 * Stock model: a product WITHOUT variants keeps its stock on Product.stock. A product WITH variants is sold per variant
 * (storefront + checkout read ProductVariant.stock), and Product.stock is kept as the total of its active variants so
 * admin lists, low-stock counts and filters stay right. Every write path that changes variant stock calls this.
 */
export function variantStockTotal(variants: { stock: number; isActive: boolean }[]): number {
  return variants.reduce((n, v) => (v.isActive ? n + Math.max(0, v.stock) : n), 0);
}

/**
 * Recomputes Product.stock from its variants. Returns the new total, or null when the product has no variants.
 * The product row is locked before the variants are read: a checkout that sold another variant has then either committed
 * (and is counted) or still has its own decrement of the total to come. NO KEY, so it does not block on the foreign-key
 * locks a checkout already holds.
 */
export async function syncVariantProductStock(tx: Prisma.TransactionClient, productId: string): Promise<number | null> {
  await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR NO KEY UPDATE`;
  const variants = await tx.productVariant.findMany({ where: { productId }, select: { stock: true, isActive: true } });
  if (variants.length === 0) return null;
  const total = variantStockTotal(variants);
  await tx.product.update({ where: { id: productId }, data: { stock: total } });
  return total;
}

export const isDefaultVariantTitle = (t: string) => /^default title$/i.test(t.trim());

/** Inventory-log note for a variant-level change: "Variant: Black · <note>" (the Shopify "Default Title" is omitted). */
export function variantLogNote(title: string, note?: string | null): string | null {
  const parts = [isDefaultVariantTitle(title) ? null : `Variant: ${title}`, note?.trim() || null].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
