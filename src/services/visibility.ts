import type { Prisma } from "@/generated/prisma/client";

// The ONE definition of "a product the public may see". Imported by the catalogue queries
// (src/services/catalog.ts), the checkout and the sitemap. Deliberately free of `server-only`
// so it can also be exercised from scripts.

/** A variant the storefront may sell: active and with an Onespot price. */
export const purchasableVariantWhere = { isActive: true, price: { gt: 0 } } satisfies Prisma.ProductVariantWhereInput;

/**
 * Public product = PUBLISHED + active + price approved, and sellable: either the product itself has a
 * price, or at least one active variant has one.
 */
export const publicProductWhere = {
  status: "PUBLISHED",
  isActive: true,
  priceApproved: true,
  OR: [{ price: { gt: 0 } }, { variants: { some: purchasableVariantWhere } }],
} satisfies Prisma.ProductWhereInput;

/** Only Onespot-hosted images are ever returned to the storefront. */
export const publicImageWhere = { permission: "UPLOADED" } satisfies Prisma.ProductImageWhereInput;
