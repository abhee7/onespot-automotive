# Onespot Automotive - QA and Security Report (catalogue import, visibility and variants)

**Date:** 2026-11-30
**Scope:** changes made after the demo-data removal: non-destructive seed, Red Rooster catalogue import engine, storefront visibility rules (`src/services/visibility.ts`), variant-aware cart/checkout/orders, and the new admin Catalogue Import, publish, pricing, variant, image-permission and fitment panels.
**Environment:** Windows 11, Node v22.22.0, Next.js 16.4.6 (Turbopack), React 19.3, Prisma 7.10.1, PostgreSQL 18 (local, DB `onespot`), dev server on `http://localhost:3000`. **Local only. Production was never contacted.**
**Starting data:** 215 imported products (DRAFT/NEEDS_REVIEW, price 0), 216 staged rows, 0 published, 1 old QA order, users admin + staff.
**Method:** HTTP requests to the running server, Next server actions called over HTTP (action ids from the dev server-reference manifest, `Next-Action` header), tsx harnesses calling the checkout service, SQL assertions, vitest, static code review. No browser tools. Every HTML response was grepped for `Something went wrong`, `Engine stalled`, `could not be loaded`, `Application error`. Temporary harness scripts were deleted afterwards.
Previous report (kept): `docs/TESTING.md` (2026-11-26, demo data).

## 1. Summary

| Area | Checks | Pass | Fail (open) | Notes |
|---|---|---|---|---|
| 1 Static (lint, typecheck, vitest, build, npm, prisma) | 8 | 8 | 0 | |
| 2 Storefront visibility (state x surface matrix) | 141 | 141 | 0 | after excluding 12 harness over-expectations, see 4 |
| 3 Cart / checkout (service level) | 35 | 35 | 0 | |
| 4 Import engine (idempotency, conflict, duplicate, export) | 17 | 17 | 0 | + 53 vitest tests |
| 5 Admin authorization | 160 | 160 | 0 | 156 HTTP + 5 action-level, 1 vacuous check redone |
| 6 Pricing and publish rules | 40 | 40 | 0 | |
| 7 Fitment | 7 | 7 | 0 | |
| 8 Regression of existing features | 33 | 33 | 0 | 17 public action checks + 16 admin product/variant/stock checks |
| 9 Security review of new code | 10 | 10 | 0 | 2 defects found and fixed (QA-01, QA-02), 1 hardening (QA-03) |
| 10 Mobile / accessibility (static + HTTP) | 5 | 5 | 0 | 1 minor fix (QA-04), observations left |

Defects: 5 found by QA fixed (1 Medium, 1 Medium, 3 Low), 1 found by the lead and fixed (Low). No Critical or High defects. 6 observations remain open (all Low/Info).

## 2. Static checks

| Command | Result |
|---|---|
| `npm run lint` | exit 0, 0 errors, 0 warnings (re-run after the fixes) |
| `npm run typecheck` (`next typegen && tsc --noEmit`) | exit 0, no diagnostics |
| `npm test` (vitest) | 2 files, **53 tests pass** (31 existing catalogue tests + 22 new in `tests/security.test.ts`: SSRF guard and CSV formula injection) |
| `npm run build` | exit 0, "Compiled successfully", TypeScript clean. **49 route entries** (incl. `/_not-found`) plus `Proxy (Middleware)`. New: `/admin/catalogue`, `/admin/catalogue/[id]`, `/api/admin/catalogue/export`. All DB pages are dynamic (`f`); only `_not-found`, `apple-icon.png`, `icon.png`, `robots.txt` static |
| `npm install --dry-run` | no ERESOLVE (`@types/node ^22` with vitest 5 / vite 8 resolves), "up to date" |
| `npx prisma migrate status` | 5 migrations found, "Database schema is up to date!" |
| `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` | "No difference detected", exit 0 |

## 3. Visibility matrix (one product temporarily published, then reverted exactly)

Test product: an imported, variant-bearing product (3 variants, 2 active motorcycles + 1 inactive motorcycle in its fitment). State changed in place, every surface fetched in every state: `/`, `/shop` (plain, `q`, `sort=price-asc|price-desc|newest|popular`, `category`, price range, `brand`), `/categories`, `/categories/[slug]`, `/brands`, `/brands/[slug]`, `/shop-by-bike`, `/shop-by-bike/[brand]`, bike+year page, `/products/[slug]`, `/api/search` (2 queries), `/sitemap.xml`.

| State of the product (all other criteria met) | Listings / search / sitemap / bike page | `/products/[slug]` | Result |
|---|---|---|---|
| NEEDS_REVIEW | absent (22 surfaces) | 404 | PASS |
| DRAFT | absent | 404 | PASS |
| ARCHIVED | absent | 404 | PASS |
| PUBLISHED but price NOT approved | absent | 404 | PASS |
| PUBLISHED, approved, product and all variant prices 0 | absent | 404 | PASS |
| PUBLISHED, approved, priced, only AUTHORIZED image (cdn.shopify.com) | listed | 200, **no image rendered**, no shopify URL | PASS |
| PUBLISHED, approved, priced, UPLOADED unsplash image | present on `/shop` (all sorts and filters), category, brand, bike+year page, `/api/search`, sitemap (exactly 1 product URL) | 200, shows the unsplash image | PASS |

Leak checks on **every** response in **every** state (public HTML and JSON): no `cdn.shopify.com`, no source image URLs, no `sourceUrl` value, no field names `sourcePrice|sourceUrl|sourceDescriptionHtml|sourceCompareAtPrice`, no `demo product|sample product|40+`, no inactive motorcycle slug in selector, brand page, bike page or product fitment list. The inactive bike's own page returns 404. Search JSON contains only `id,name,slug,price,priceFrom,variantCount,image,category`.
A control product in the same category (not published) never appeared in sitemap, search or listings (related products: with one public product the "related" block shows nothing and never shows drafts).

Harness flags that were not defects (12 of 141): `/brands/red-rooster-performance` shows the brand's own official-website link (`Brand.website`, intentional, not product source data); `/`, `/categories`, `/brands`, `/shop-by-bike` do not list a non-featured single product by design.

**Empty states (0 public products):** `/shop`, `/categories/helmets`, `/brands/red-rooster-performance` and the bike+year page show "Products are being updated. Check back soon." and zero `/products/` links. `/shop-by-bike/royal-enfield` shows a "Catalogue being updated - message us on WhatsApp" banner and "0 accessories" per model (wording differs from the other pages, see OBS-05). `/`, `/shop`, brand and bike pages contain none of "demo product", "sample product", "40+".

## 4. Cart and checkout (tsx harness against `placeOrder`/`resolveCart`, 35 checks, all pass)

Temporary products: one without variants, one with 2 active + 1 inactive variants, one DRAFT with a variant, one with only an AUTHORIZED image.

| Check | Result |
|---|---|
| product-level order: price from DB, shipping 149 below threshold, stock 5 to 3, InventoryLog `SALE` -2 (prev 5, new 3) | PASS |
| variant order with client-supplied `price: 1` and `unitPrice: 1` in the payload: DB variant price (1500) used | PASS |
| variant stock decremented (5 to 3), product-level stock untouched, `salesCount` incremented, InventoryLog written with variant title | PASS |
| `OrderItem` snapshots `variantId`, `variantTitle`, variant SKU, `unitPrice`, image | PASS |
| free shipping at subtotal >= threshold | PASS |
| rejected: variant product without a variant, inactive variant, foreign variant id (variant of another product), unknown variant, DRAFT product (with/without variant), unknown product, price not approved | PASS (8) |
| rejected: quantity above stock (variant and product level), clear messages ("out of stock", "Only 2 x ... left") | PASS |
| a failing second line rolls back the first (stock unchanged) | PASS |
| Zod: qty 0, 11, 1.5, empty cart, 51 lines rejected | PASS (5) |
| two parallel orders for the same variant (stock 3, qty 2 each): exactly 1 succeeds, stock never negative | PASS |
| duplicate lines merged and capped at 10 | PASS |
| product with only AUTHORIZED image: order line has no image URL, product page has no image and no shopify URL | PASS |
| rate limit (via HTTP `placeDemoOrder` action, one IP): calls 1-8 handled, calls 9-10 return "Too many orders from this device" | PASS |
| `validateCart` on DRAFT/unknown ids: `available:false`, price 0, name "Unavailable item" (no draft name leaked) | PASS |

Cleanup: test orders, customer, inventory logs and products deleted; DB back to 1 order, 1 customer, 0 InventoryLog rows.

## 5. Import engine

| Test | Result |
|---|---|
| `npm test` | 53 pass |
| `npx tsx scripts/catalogue-sync.ts` twice, then `--import-ready` | "216 updated, 0 new, 0 conflicts, 0 possible duplicates" both times; `--import-ready` imported 0; table counts (Product, Variant, Image, Compatibility, Motorcycle, SourceProduct, Brand, Category) identical before/after |
| Conflict detection: set one staged row's `title` (and `data.title`) to a tweaked value, re-sync | exactly **1 conflict** recorded (`{"title":{"before":"QA TWEAKED TITLE","after":"Altair Black"}}`), CONFLICT log written; linked Product name/price/status unchanged (md5 of all products identical before/after); next re-sync: **0 conflicts** (count also 0 at the start). Test log row deleted |
| Duplicate detection: manual product with the same title as the one non-imported staged row | row flagged `possible_duplicate`, `duplicateOfId` set, status stays NEEDS_REVIEW, `--import-ready` imported 0 and did not auto-merge. After deleting the manual product and re-syncing the flag cleared. Test logs deleted |
| Export `/api/admin/catalogue/export` | no cookie 401; STAFF/ADMIN 200; CSV starts with bytes EF BB BF, `text/csv`, `Cache-Control: no-store`; JSON parses (staged and products scope); invalid `format`/`status` give 400; scan of all four outputs found no user or customer email, no password hash, no `AUTH_SECRET`/`DATABASE_URL`/`CLOUDINARY_*`, no order/shipping fields |

## 6. Security tests

**Admin authorization (160 checks, all pass).** 30 admin routes (every page including `/admin/catalogue`, `?view=batches|log`, status tabs, `/admin/catalogue/[id]`, products, `products/[id]`, `products/new`, motorcycles, orders, customers, settings): **no cookie redirects to `/admin/login` for all 30**. Tampered signature, swapped payload, expired, `alg:none`, wrong secret and garbage tokens are rejected on 5 sensitive routes each (API returns 401). Valid-signature tokens for a CUSTOMER user, a CUSTOMER claiming `role: ADMIN`, an inactive STAFF user and a deleted user are all redirected to login (the guard reads role and `isActive` from the DB, never from the JWT). ADMIN gets 200 and no error text on all 30 routes; STAFF gets 200 on 29 and is sent to `/admin?denied=1` for Settings (the redirect arrives in the streamed body, no settings form leaks). `/admin/catalogue/<bad id>` is a 404.
`updateAuthorizationAction`: STAFF call blocked (redirect to `/admin?denied=1`), a STAFF token forging `role: ADMIN` blocked, anonymous blocked, DB row and log count unchanged in all three; ADMIN with `{}` or a wrong type is rejected by Zod. `saveSettingsAction` blocked for STAFF.

**Server action review (43 exported functions in `src/actions/admin/*.ts`).** Every action except `loginAction`/`logoutAction` (public by design, Zod-validated, rate-limited) calls `requireRole` as its first statement; `updateAuthorizationAction` and `saveSettingsAction` require ADMIN; everything else ADMIN or STAFF. Every action with input validates it with Zod or `validId`. No gaps found. Note: the DB-fresh role check means a stale JWT role is never trusted.

**Raw SQL / injection.** Only 3 raw queries exist: `inventory.ts` (tagged template, parameterised), `catalogue-view.ts` (two `Prisma.sql` queries, no user input). No `$queryRawUnsafe`/`$executeRawUnsafe`, no string-concatenated SQL.
**XSS.** The only `dangerouslySetInnerHTML` is the product JSON-LD (`<` escaped to `<`). Source HTML (`sourceDescriptionHtml`) is never rendered as HTML: the admin detail page converts it with `htmlToText`, the storefront shows only the Onespot `description`, passed through `toPlain`.
**SSRF.** `uploadFromUrl` previously allowed `http:`, followed up to 20 redirects unchecked and buffered the whole body before checking size (QA-01, fixed): now https only, no credentials, loopback/private/link-local/metadata hosts refused, manual redirects capped at 3 with each hop re-validated, size limit enforced while streaming (and by `Content-Length`). 14 unit tests added.
**CSV injection.** `csvEscape` prefixes `'` for cells starting with `= + - @ TAB CR` (plain negative numbers kept); 8 unit tests including BOM and CRLF.
**Secrets.** No secret is logged or exported; scripts print only the DB host; `AUTH_SECRET` falls back to a dev constant only when `NODE_ENV !== production` (production throws).
**Upload route** (`/api/admin/upload`): no cookie 401, CUSTOMER token 401, no file 400, SVG 415, text declared as PNG 415 (magic-byte check), HTML declared as JPEG 415, 6 MB 413, empty file 400; no `MediaAsset` rows created by bad files. (Valid uploads store locally because Cloudinary is not configured.)
**Image permission bypass** (QA-02, fixed): see bug list; verified with 6 HTTP checks (create and update with a fake image `id` plus a `cdn.shopify.com` URL are now rejected and nothing is persisted).

## 7. Pricing, publish, fitment

| Check | Result |
|---|---|
| `setPriceAction` rejects negative, fractional, string, > 100,000,000, GST 150, compare-at <= price (equal and lower), negative/fractional compare-at, approving a price of 0, foreign variant id, negative variant price, variant MRP <= price; none wrote a log row | PASS (13) |
| valid STAFF `setPriceAction` writes PriceChangeLog rows (product price/compare-at plus per-variant rows, all with the user id) | PASS |
| publish blocked: price unapproved (also lists missing UPLOADED image), no UPLOADED image (only AUTHORIZED), description blank, an active variant at price 0; status stays non-PUBLISHED | PASS (5) |
| publish succeeds when all gates pass; product page 200; `unpublishAction` returns it to DRAFT and the page is 404 again | PASS |
| `publishAction` with `[]`, 501 ids, unknown id: rejected / "Product not found" without a crash | PASS |
| `useSourcePriceAction` copies source price as a starting point and resets approval to false | PASS |
| `setFitmentVerifiedAction`: toggles true and false, logged, unknown id and non-boolean rejected | PASS |
| all 472 Compatibility rows: `source = IMPORTED`, `verified = false`, non-empty `evidence`; no MANUAL rows | PASS |
| Shop by Bike shows only active motorcycles (33 active, 24 inactive in DB; inactive ones never in selectors, brand page, bike page, product fitment) | PASS |

All changes reverted: DRAFT 24 / NEEDS_REVIEW 191, 0 published, all prices 0, 0 approved, 533 images AUTHORIZED, 0 PriceChangeLog, 0 InventoryLog, 0 verified fitment, authorisation note intact (see Process note).

## 8. Regression of existing features

`submitEnquiry` (valid, short message, no contact, oversize name rejected; DRAFT or unknown `productId` is not linked; rate limit 6 per 10 min then blocked), `logWhatsAppEnquiry` (ignores DRAFT product and oversize id), `placeDemoOrder` Zod errors (email, qty 0, qty 11), `validateCart`, admin overview/orders/customers/enquiries/inventory/media/motorcycles/modifications/reviews/settings pages (200, clean, both roles), `createProductAction`/`updateProductAction` (new product is DRAFT, price unapproved, image UPLOADED; existing image rows keep permission, only alt/order change), `saveVariantsAction` (no price field, foreign variant id rejected, negative stock rejected), `adjustStockAction` (below 0 rejected, +5 logged), `toggleProductActiveAction` empty id rejected, media upload route (section 6), brands wall page. My Garage and the fit banner: code review only (they use the active-only `getMotorcycleOptions`; saved bikes are keyed by slug). The live-refresh overview is a client poll; its page and server data load were checked (200), the polling itself needs a browser.

## 9. Bug list

| ID | Severity | Description | File | Status |
|---|---|---|---|---|
| LEAD-01 | Low | Catalogue summary showed "Re-sync conflicts: 216" with zero real conflicts: `sync.ts` stored "no conflict" as `Prisma.JsonNull` while `queries.ts` counted anything not `DbNull`. Fixed by the lead (`sync.ts` writes `DbNull`; the count excludes both); local rows were reset to NULL. Re-verified here: 0 before the conflict test, 1 with one real conflict, 0 after | `src/services/admin/catalogue/sync.ts`, `src/services/admin/catalogue/queries.ts` | Fixed (by lead) |
| QA-01 | Medium | SSRF in `uploadFromUrl`: allowed `http:`, unlimited redirect following (private hosts reachable via a redirect), full body buffered before the 10 MB check. Now https only, host guard, 3 manual redirects each re-validated, streaming size cap. Unit tested | `src/services/admin/storage.ts`, new `src/services/admin/catalogue/url-safety.ts`, `tests/security.test.ts` | Fixed |
| QA-02 | Medium | Image allow-list bypass: `productImageSchema` accepts any URL when the row has an `id`; `createProductAction` / `updateProductAction` then stored non-owned ids as new `UPLOADED` rows, so an admin/staff caller could publish any URL (e.g. cdn.shopify.com) as an Onespot-hosted image, defeating the permission workflow. Now every row that is not an existing image of the product must pass `isAllowedImageUrl` (update rolls back) | `src/actions/admin/products.ts` | Fixed |
| QA-03 | Low | `prisma/seed.ts` used the well-known default admin/staff passwords whenever `NODE_ENV` was not `production`, so seeding a remote DB from a shell could create a user with a public password (only if users were missing). Fallbacks now apply only to a localhost database | `prisma/seed.ts` | Fixed |
| QA-04 | Low | Variant selector: `aria-labelledby`/`id` built from the option name; names with spaces ("Frame Colour") produce an invalid multi-token reference. Ids now sanitised | `src/components/product-detail/product-purchase.tsx` | Fixed |
| QA-05 | Low | Process defect in this QA run (not product code): my first authorisation-action probe re-saved the note as empty and clobbered `CatalogueSource.authorizationNote`. Detected by re-reading the audit log, note restored verbatim from the log's `before` value, the test AUTHORIZATION log row removed; STAFF-block checks redone with correct fields | DB only | Fixed |
| OBS-01 | Low | Rate limits key on `x-forwarded-for` and are per instance in memory; a client can rotate the header on a host that does not overwrite it (Vercel does). Needs a shared store for multi-instance hosting | `src/lib/rate-limit.ts` | Open |
| OBS-02 | Low | Conflict is a one-shot signal: the next sync overwrites the staged row with the new source values, so an unreviewed conflict disappears silently (the CONFLICT log row stays) | `src/services/admin/catalogue/sync.ts` | Open |
| OBS-03 | Low | `placeOrder` upserts `Customer` by email and overwrites `name`/`phone` from the order form (any visitor can change a known customer's name). Pre-existing | `src/services/checkout.ts` | Open |
| OBS-04 | Low | Order numbers are time-based with a 2-digit random suffix; a collision returns the generic "couldn't place your order" error (unique constraint). Very unlikely at current volume | `src/services/checkout.ts` | Open |
| OBS-05 | Info | `/shop-by-bike/[brand]` empty state wording ("Catalogue being updated...") differs from "Products are being updated. Check back soon." used on shop, category, brand and bike+year pages | `src/app/(store)/shop-by-bike/[brand]/page.tsx` | Open |
| OBS-06 | Info | Variant selector buttons are all in the tab order (no roving tabindex / arrow-key support) and "sold out" is only a `title`, not announced. Keyboard operable, aria semantics correct | `src/components/product-detail/product-purchase.tsx` | Open |

## 10. Mobile and accessibility (static plus HTTP)

Admin catalogue table: the shared `Table` wrapper has `overflow-x-auto`, header and row checkboxes have `aria-label` ("Select all on this page", "Select <title>"). Product panels (variants, pricing, image tools): every icon button has an `aria-label` (Move up/down, Remove image/variant/spec) and switches/inputs are labelled (Price approved, Variant active/title/SKU/price/MRP/stock). Publish checklist is a labelled list. Storefront variant selector: `role="radiogroup"` labelled by the option title, buttons `role="radio"` with `aria-checked`, `disabled` for impossible combinations, native `<button type="button">` so Enter/Space work (OBS-06 for arrow keys). Not run in a real viewport (see below).

## 11. Tests NOT run

- **Browser end to end (Playwright not installed, browser tools not used):** no real clicks, layout at 375/768 px, focus order, toasts, live auto-refresh polling, variant selection UI, cart drawer.
- **Razorpay / Shiprocket:** not implemented (checkout is DEMO mode, no payment).
- **Cloudinary upload (`uploadAuthorizedImages`, `uploadFromUrl` network path):** no credentials; only the guard logic is unit tested, and the "not configured" error path is by design.
- **Production:** not tested by design; no production URL was used.
- Multi-instance rate limiting, large concurrency load, email delivery (none exists).

## 12. Manual checklist (before launch)

1. Add `CLOUDINARY_*` locally and on Vercel, run Admin > Catalogue > Upload authorised images on one product, confirm it becomes UPLOADED and shows publicly.
2. Set a price on one product, approve it, publish, and view it on `/shop`, its category, brand page, bike page and in search on a phone and a desktop.
3. On that product page pick every variant option with the keyboard; confirm price, stock badge, SKU and WhatsApp text change; add each variant to the cart; reload the cart (persisted lines keep `variantId`).
4. Place a demo order with a variant and check Admin > Orders shows the variant title, and Inventory shows the variant sale.
5. Admin > Catalogue on a 375 px phone: table scrolls horizontally, bulk bar usable, import/publish dialogs fit.
6. Sign in as STAFF: Settings must redirect; authorisation switches must be absent or refuse.
7. Download the CSV export in Excel; open a cell starting with `=` to confirm it is neutralised and the BOM keeps non-ASCII text intact.
8. My Garage: save a bike, deactivate that motorcycle in Admin, confirm it disappears from the garage and fit banner.
9. Confirm production `AUTH_SECRET`, `SEED_*` passwords and `CLOUDINARY_*` are set in Vercel before the next deploy; run `prisma migrate deploy` only through the normal deploy path.
10. Re-run `npm run lint`, `typecheck`, `test`, `build` after any further edits.

## Process note

Scratch data created by this QA (test products, orders, customer, users, enquiries, logs, price/inventory rows) was removed and all modified rows restored; final local state matches the starting state (215 products DRAFT/NEEDS_REVIEW at price 0, 216 staged rows, 1 old order, 2 users, 0 published, 0 PriceChangeLog, 0 InventoryLog, 0 enquiries). The sync batches and activity-log rows from the idempotency re-runs remain as normal import history. Harness scripts and the temporary `node_modules` junction in the scratch directory were deleted.
