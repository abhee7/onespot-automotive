# Database Migration — Real Catalogue & Import Pipeline

Migration: `prisma/migrations/20261130120000_catalogue_import/migration.sql` (additive only — no drops, no column
removals). Pre-existing products are kept `PUBLISHED` with `priceApproved = true` by the data step at the end of
the migration; everything created afterwards defaults to `DRAFT`.

Backups taken before any destructive step (git-ignored `backups/`, contain customer data — never commit):
`local-onespot-<stamp>.dump`, `production-neon-<stamp>.dump` (pg_dump custom format; restore with
`pg_restore --clean --no-owner -d <url> <file>`).

## New / changed models (contract for all agents)

### `Product` (extended)
| Field | Meaning |
|---|---|
| `status` `ProductStatus` | `DRAFT` (default) · `NEEDS_REVIEW` · `PUBLISHED` · `ARCHIVED`. **Storefront shows only `PUBLISHED` + `isActive` + `priceApproved` + `price > 0`.** |
| `publishedAt` | set when published |
| `price` / `compareAtPrice` | **Onespot** selling price / MRP (INR). Imports set `price = 0` — never copied from the source automatically. |
| `priceApproved` | admin approval of the Onespot price; required to publish |
| `purchaseCost`, `gstRatePercent` | only when independently supplied/verified |
| `isSample` | default now `false` (demo data removed) |
| `sourceName`, `sourceUrl` (unique), `sourceProductId`, `sourceDescriptionHtml`, `sourcePrice`, `sourceCompareAtPrice`, `sourceCurrency`, `sourceExtractedAt` | provenance — **never displayed as Onespot data** |
| `onespotEditedAt` | set on every admin edit; re-sync never overwrites Onespot fields, it records a `conflict` instead |

### `ProductVariant` (new)
`title`, `sku?` (unique), `options` JSON `{ optionName: value }`, `position`, `price` (Onespot, 0 = unset),
`compareAtPrice?`, `stock`, `isActive`, `weightGrams?`, source: `sourceVariantId?` (unique), `sourcePrice?`,
`sourceCompareAtPrice?`, `sourceAvailable?` (source flag only, never Onespot stock).
Products with variants: storefront price = lowest active variant price; cart lines carry `variantId`.

### `OrderItem` (extended)
`variantId?` (SET NULL) and `variantTitle?` snapshot.

### `ProductImage` (extended)
`permission` `ImagePermission`: `SOURCE_REFERENCE` · `AWAITING_PERMISSION` · `AUTHORIZED` (rights confirmed, not yet
copied) · `UPLOADED` (Onespot storage — **only state shown publicly**) · `MISSING`. Plus `sourceUrl?`, `publicId?`
(Cloudinary), `width?`, `height?`. Default `UPLOADED` (admin uploads).

### `Compatibility` (extended)
`source` `FitmentSource` (`MANUAL` | `IMPORTED`), `evidence?` (quoted source text), `sourceUrl?`.
`verified` stays `false` for imports — only an admin can verify.

### Catalogue import models (new)
- **`CatalogueSource`** — `key` (e.g. `red-rooster-performance`), `name`, `baseUrl`, `brandSlug`, `imagesAuthorized`,
  `descriptionsAuthorized`, `authorizationNote`, `authorizedAt`, `authorizedById`.
- **`SourceProduct`** — one staged row per source product: `sourceProductId`, `handle`, `sourceUrl` (unique), `title`,
  `vendor`, `productType`, `status` `CatalogueImportStatus` (`DISCOVERED` · `EXTRACTED` · `NEEDS_REVIEW` ·
  `IMAGE_PERMISSION_PENDING` · `READY_TO_IMPORT` · `IMPORTED` · `PUBLISHED` · `FAILED` · `ARCHIVED`), `reviewFlags[]`,
  `data` (full extracted JSON), `variantCount`, `imageCount`, `sourcePriceMin/Max`, `duplicateOfId?`, `conflict?`,
  `error?`, `extractedAt`, `importedAt?`, `productId?` (unique → imported Onespot product, SET NULL).
- **`ImportBatch`** — `kind` (SYNC | IMPORT | IMAGE_UPLOAD | PUBLISH), `status` (RUNNING | COMPLETED | PARTIAL | FAILED),
  `total/processed/succeeded/failed`, `notes`, timestamps, `sourceId?`, `userId?`.
- **`ImportLog`** — activity log: `level` (INFO/WARN/ERROR), `action`, `message`, `data?`, `productId?`, `userId?`,
  `batchId?`, `sourceProductId?`.
- **`PriceChangeLog`** — `field` (price | compareAtPrice | purchaseCost | priceApproved), `oldValue`, `newValue`,
  `note?`, `productId`, `variantId?`, `userId?`.

## Rules
- Matching order for duplicates: `sourceUrl` → `sourceProductId` → variant `sourceVariantId` → SKU → normalised title.
- Imports create `DRAFT` products (or `NEEDS_REVIEW` when review flags exist), never `PUBLISHED`.
- Never `prisma migrate reset` on production; production uses `prisma migrate deploy` only.
