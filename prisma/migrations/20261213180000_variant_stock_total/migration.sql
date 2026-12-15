-- Data-only migration (no schema change).
-- Products with variants are sold per variant: the storefront and checkout read "ProductVariant".stock. Stock typed
-- on the product itself (Inventory → Adjust stock or the product form) never reached the store, which kept showing
-- "Out of stock". From now on admin stock edits go to the variant and "Product".stock is the total of the active
-- variants (src/services/stock.ts). This backfills existing rows to that rule.

-- 1. Move product-level stock onto the variant where that is unambiguous: exactly one variant, holding no stock yet.
UPDATE "ProductVariant" v
SET "stock" = p."stock", "updatedAt" = now()
FROM "Product" p
WHERE v."productId" = p."id"
  AND p."stock" > 0
  AND v."stock" = 0
  AND (SELECT count(*) FROM "ProductVariant" x WHERE x."productId" = p."id") = 1;

-- 2. Product stock = total of its active variants. A multi-variant product whose stock was typed on the product while
--    all its variants are at 0 is left alone, so that number is not lost (it is not clear which variant it belongs to).
UPDATE "Product" p
SET "stock" = s."total"
FROM (
  SELECT "productId",
         count(*) AS "n",
         COALESCE(SUM(GREATEST("stock", 0)) FILTER (WHERE "isActive"), 0) AS "total"
  FROM "ProductVariant"
  GROUP BY "productId"
) s
WHERE s."productId" = p."id"
  AND p."stock" <> s."total"
  AND NOT (s."n" > 1 AND p."stock" > 0 AND s."total" = 0);
