# Red Rooster Performance — Import Report

**Date:** 30 Nov 2026 · **Environment:** local database (production import is scheduled after the storefront release —
see `docs/PRODUCTION_DEPLOYMENT.md` step 6) · **Source:** https://redroosterperformance.com (Shopify, public catalogue)

## Pipeline
`scripts/red-rooster/extract.ts` (public JSON, robots-compliant, 76 requests, 1.25 s apart; one HTTP 429 on an
optional HTML check → stopped, no retry) → `data/red-rooster-products.{json,csv}` →
`scripts/catalogue-sync.ts` (staging, validation, duplicate detection, mapping) → `--import-ready` (draft products).
Re-runs are idempotent (verified: second sync changed nothing).

## Totals
| Measure | Count |
|---|---|
| Source products discovered (public JSON) | **216** (the `all` collection reports 285; 69 are not publicly listed) |
| Products extracted | 216 |
| Variants extracted / imported | 455 / 454 |
| Collections | 73 |
| Staged `READY_TO_IMPORT` → imported | **215** |
| Staged `NEEDS_REVIEW` (not imported) | 1 (`polestar-polish`: no price, no images) |
| Imported products — `NEEDS_REVIEW` / `DRAFT` | 191 / 24 |
| **Published** | **0** (awaiting Onespot prices, uploaded images and review) |
| Products with an approved Onespot price | 0 |
| Images referenced / `AUTHORIZED` (permission recorded) / `UPLOADED` | 533 / 533 / **0** (Cloudinary not configured) |
| Fitment rows created (all `IMPORTED`, unverified) | 472 (0 verified) |
| Motorcycles created inactive (need production years) | 24 (+ brands Jawa, Yezdi, Hero) |
| Duplicates detected against existing products | 0 (catalogue was empty after demo cleanup) |

## Category mapping (`src/services/admin/catalogue/category-map.ts`)
exhaust-systems 181 · performance-accessories 32 (33 flagged `category_guess`) · helmets 1 · riding-gear 1.

## Review flags
| Flag | Products | Meaning / action |
|---|---|---|
| `no_specs` | 178 | no explicit "label: value" specs in the source — add verified specs or leave blank |
| `generated_sku` | 175 | source had no SKU → internal code `RRP-<HANDLE>` assigned |
| `missing_sku` | 165 | at least one variant without SKU |
| `description_has_claims` | 75 | performance/legal wording (HP, dB, "legal") — review before publishing |
| `multi_variant` | 58 | finish/fitment options imported as variants |
| `variant_sku_collision` | 50 | source reuses a SKU across products → variant SKU left empty |
| `missing_description` | 40 | write an Onespot description before publishing |
| `category_guess` | 33 | confirm category |
| `fitment_unclear` | 15 | ambiguous model text skipped — add fitment manually |
| `no_compatibility` | 10 | no motorcycle named in the source (9 imported products have no fitment) |

## Guarantees (verified by SQL after import)
0 products published · all prices `0` and unapproved · all 472 fitment rows `verified = false`, `source = IMPORTED`
with quoted evidence · no image marked `UPLOADED` · every imported product has `sourceUrl` + source price kept
separately from the Onespot price · Onespot fields are never overwritten by a re-sync (conflicts are recorded instead).

## To publish a product
Set and approve the Onespot price (Admin → Products → product → Pricing) · upload authorised images to Cloudinary
(needs `CLOUDINARY_*`) · review description/claims and category · verify fitment where physically confirmed · Publish
(the checklist blocks publishing until all of these pass).
