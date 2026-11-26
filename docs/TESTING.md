# Onespot Automotive - QA Testing Report

**Date:** 2026-11-26
**Build under test:** Next.js 16.4.6 (Turbopack), React 19.3, Tailwind v4, Prisma 7, PostgreSQL 18 (local, trust auth)
**Environment:** Windows 11, Node v22.22.0, dev server on `http://localhost:3000`, production build served by `next start` on port 3100 for comparison. Seeded demo database (40 products, 33 motorcycles, 31 orders, 77 compatibility rows).
**Method:** automated HTTP checks (Node `fetch` against the running server), SQL assertions, Zod schema probes with `tsx`, static analysis and code review. No browser automation was used, so interaction-heavy features are listed in the manual checklist (section 10).

Every HTML response was scanned for the error-boundary strings `Something went wrong`, `Engine stalled`, `could not be loaded`, `Application error` and `digest`, because Next streams pages and a render error can still return HTTP 200.

## 1. Summary

| Area | Checks | Pass | Fail (open) | Notes |
|---|---|---|---|---|
| Static (lint, typecheck, build) | 3 | 3 | 0 | 0 errors, 0 warnings after fixes |
| Storefront route matrix | 126 | 126 | 0 | 5 expected-404 pages contain the framework digest `NEXT_HTTP_ERROR_FALLBACK;404` (not an error) |
| Shop by Bike set equality | 14 | 14 | 0 | 7 motorcycles, 5 brands, 2 years each, plus 5 out-of-range 404s |
| Zod schemas (checkout, cart, enquiry) | 29 | 29 | 0 | 1 defect found and fixed (BUG-02) |
| DB invariants | 16 | 16 | 0 | |
| Admin and security | 100 | 100 | 0 | 5 harness flags re-verified as correct behaviour (see 7) |
| Server action guard review | 27 actions | 27 | 0 | 1 gap class found and fixed (BUG-03) |
| Content and quality (greps) | 8 | 8 | 0 | |
| Image URLs (DB) | 78 unique | 78 | 0 | HEAD 200 for all |
| Performance review | 4 | 4 | 0 | Observations only (BUG-08) |

Defects: 4 fixed, 4 open (all Low or Info). No Critical or High defects were found.

## 2. Static checks

| Command | Result |
|---|---|
| `npm run lint` | Exit 0. Initially 1 warning (unused `eslint-disable` in `prisma/seed.ts`), fixed. Final: 0 errors, 0 warnings. |
| `npm run typecheck` (`next typegen && tsc --noEmit`) | Exit 0, no diagnostics. |
| `npm run build` | Exit 0. "Compiled successfully", TypeScript finished clean, 43 route entries (including `/_not-found`) plus the `Proxy (Middleware)` entry, no warnings. All DB pages are dynamic (`f`); `/icon.svg`, `/robots.txt` and `/_not-found` are static. |

Lint, typecheck and build were re-run after the last code change and are green.

## 3. Storefront route matrix (dev server, 126 requests)

| Group | Count | Expected | Result |
|---|---|---|---|
| Home, shop (plain, `q=helmet`, category + sort, brand + price + availability, bike + year, `page=2`) | 7 | 200 | 7 pass |
| `/categories` and every `/categories/<slug>` | 11 | 200 | 11 pass |
| Every `/products/<slug>` (all 40) | 40 | 200 | 40 pass |
| `/modifications` and every `/modifications/<slug>` | 7 | 200 | 7 pass |
| `/our-work`, `/about`, `/contact`, `/cart`, `/checkout`, `/wishlist` | 6 | 200 | 6 pass |
| `/shop-by-bike`, every brand page, newest-year page for every motorcycle (33) | 1 + 10 + 33 | 200 | 44 pass |
| `/products/nope`, `/categories/nope`, `/modifications/nope`, `/shop-by-bike/nope`, `/shop-by-bike/royal-enfield/continental-gt-650/1999`, `/does-not-exist` | 6 | 404 | 6 pass |
| `/sitemap.xml`, `/robots.txt`, `/api/search?q=exhaust`, `/icon.svg` | 4 | 200 | 4 pass (search JSON has `items`) |

Additional per-page checks on all 200 pages: exactly one `<h1>` on every storefront page, a `<title>` and meta description on every page, and `<html lang="en-IN">`. Largest HTML: `/` at 440 KB dev / 421 KB production (uncompressed, served gzip), all below 500 KB.

The production build (`next start`) returned identical results (121 pass, 5 expected 404 pages flagged only by the `digest` string).

## 4. Shop by Bike set equality

Expected sets were computed with SQL (active product, Compatibility row for that motorcycle, `yearFrom` null or <= Y, `yearTo` null or >= Y) and compared with the `/products/<slug>` links rendered on `/shop-by-bike/<brand>/<model>/<year>`, following `?page=N` links. Sets must be equal (no missing and no extra products).

| Motorcycle | Year | Expected | Rendered | Result |
|---|---|---|---|---|
| royal-enfield / interceptor-650 | 2019 | 6 | 6 | PASS |
| royal-enfield / interceptor-650 | 2024 | 7 | 7 | PASS (touring rack only in 2024) |
| bmw-motorrad / g-310-gs | 2018 | 8 | 8 | PASS |
| bmw-motorrad / g-310-gs | 2023 | 8 | 8 | PASS |
| ktm / 390-duke | 2024 | 6 | 6 | PASS |
| ktm / 390-duke | 2026 | 5 | 5 | PASS |
| royal-enfield / himalayan-450 | 2024 | 10 | 10 | PASS |
| royal-enfield / himalayan-450 | 2026 | 10 | 10 | PASS |
| yamaha / r15-v4 | 2021 | 4 | 4 | PASS |
| yamaha / r15-v4 | 2025 | 4 | 4 | PASS |
| triumph / speed-400 | 2023 | 3 | 3 | PASS |
| triumph / speed-400 | 2026 | 3 | 3 | PASS |
| yamaha / fz-s-fi (zero products) | 2020 | 0 | 0 | PASS ("No accessories found for your bike yet" shown) |
| yamaha / fz-s-fi (zero products) | 2026 | 0 | 0 | PASS (empty state shown) |

Out-of-range years return 404: interceptor-650 2017 and 2027, g-310-gs 2017, ktm 390-duke 2023 (model starts 2024), non-numeric year `abc`.
Limitation: no seeded motorcycle has more than 12 matching products, so the multi-page path of this route was not exercised. Pagination itself was verified on `/shop?page=2`.

## 5. Checkout and business logic

**Code review of `src/actions/storefront.ts` (`placeDemoOrder`)**: customer and cart are validated with Zod; duplicate lines are merged and capped at 10; product prices come from the database inside the transaction (client prices are ignored, verified: the cart schema strips a `price` key); inactive or missing products abort the order; stock is checked and then decremented atomically with `updateMany ... stock >= qty`, which rolls back the entire transaction on a race; an `InventoryLog` (`SALE`) is written per line with correct previous/new stock; subtotal, shipping (`subtotal >= freeShippingThreshold` means free, otherwise flat fee, using the shared `src/lib/shipping.ts` for both client and server) and total are computed server side. No logic bug found. Observations are listed as BUG-06 and BUG-07.

**Zod schema probes** (29 checks, all pass after BUG-02 fix): valid checkout accepted and email lowercased; rejected: PIN `011001`, `41100`, `41100a`; phones `12345`, `5876543210`, `987654321`, `98765abcde`, `09876543210`; bad email, 1-character name, short address, 501-character notes, empty state; empty cart, quantity 0, 11, 1.5, -1, `"2"`, 51 lines, non-array; accepted: quantity 10, phones `9876543210`, `98765 43210`, `+919876543210`, `91-98765-43210`; enquiry accepted with phone only, rejected with short message, bad phone, unknown type.

**DB invariants (SQL)**

| Invariant | Violations |
|---|---|
| Negative product stock | 0 |
| Order total = subtotal + shippingFee - discount | 0 |
| OrderItem lineTotal = unitPrice x quantity | 0 |
| Order subtotal = sum of its lineTotals | 0 |
| Orders without items | 0 |
| Compatibility yearFrom > yearTo | 0 |
| Compatibility range outside its motorcycle's range | 0 |
| Duplicate product slugs / SKUs (case-insensitive) / order numbers | 0 / 0 / 0 |
| Price <= 0, compareAtPrice <= price, products without images | 0 / 0 / 0 |
| InventoryLog arithmetic (new = previous + change) | 0 |
| Product stock differs from latest InventoryLog newStock | 0 |
| Review rating outside 1-5 | 0 |

No data was modified by the test run. Two temporary users were inserted for the security tests and deleted afterwards (User table back to 2 rows). No orders were placed.

## 6. Server action guard review (`src/actions/admin/*.ts`)

Every exported async function except `loginAction` calls `requireRole` (or `requireUser`) before doing any work. `logoutAction` clears the cookie only and carries no data access, so it is intentionally unguarded. `saveSettingsAction` requires `ADMIN` only. Roles are loaded fresh from the database (`getCurrentUser`), never from the JWT.

Finding: 22 actions took bare `id`, `isActive`, `field` or `folder` arguments (delete, toggle, update-by-id, `checkProductUniqueAction`, `listMediaAction`) without any Zod validation, although their object inputs were validated (BUG-03). Fixed with a shared `validId()` Zod helper in `src/actions/admin/result.ts`, called after the role guard. `checkProductUniqueAction` now rejects unknown fields and over-long values, and `listMediaAction` ignores a non-string or over-long folder.

## 7. Admin and security results

| Test | Result |
|---|---|
| No cookie, all 24 `/admin/*` routes (list from `src/app/admin`, incl. detail pages and filters) | 24 of 24 redirect (307) to `/admin/login` |
| No cookie, `POST` and `GET /api/admin/upload` | 401 |
| Tampered signature, signed with the wrong key, expired, `alg: none` | Rejected on `/admin`, `/admin/products` and upload (24 checks, all redirect or 401) |
| Valid signature but user is CUSTOMER, or `isActive=false`, or user does not exist (DB-fresh guard) | Rejected on all routes and on upload (including a CUSTOMER user whose JWT claims ADMIN) |
| ADMIN token, 25 admin URLs including real product, order, customer and modification ids and the filters `products?bike=royal-enfield-interceptor-650&year=2024`, `orders?status=PENDING`, `inventory?tab=log`, `motorcycles?tab=brands` | 200, no error-boundary text |
| STAFF token, same URLs | 200 everywhere except `/admin/settings`, which is denied (redirect to `/admin?denied=1`) |

Notes on 5 flagged results from the harness, all verified as correct behaviour: `/admin/login` with a valid session and legacy `/admin/products/motorcycles` are intentional redirects (they contain the Next redirect digest), and STAFF on `/admin/settings` returned a streamed `NEXT_REDIRECT;replace;/admin?denied=1` body (HTTP 200 with a meta refresh, because the panel's `loading.tsx` flushes the shell first). The settings content was never present in the response.

Static security review: no secrets committed (only empty placeholders in `.env.example`); `.env` is git-ignored; the dev-only fallback JWT secret throws in production when `AUTH_SECRET` is missing; the only `dangerouslySetInnerHTML` is product JSON-LD, `JSON.stringify`-ed with `<` escaped; `passwordHash` is used only in `src/actions/admin/auth.ts` (server) and never reaches a client component or DTO; login has a rate limiter (`src/lib/auth/rate-limit.ts`) and a constant-time dummy-hash comparison. `.gitignore` ignored `.env.example` (BUG-01, fixed with `!.env.example`).

## 8. Content and quality

| Check | Result |
|---|---|
| Mojibake (`Â`, `â€`, `Ã`) in project files | 0 occurrences (earlier suspicion was PowerShell console encoding only; files are valid UTF-8) |
| `href="#"`, `href=""`, empty `onClick` in `src` | 0 |
| `next/image` usages (22): `alt` present, `sizes` on every `fill` image, fixed width otherwise | All pass. Decorative backgrounds use `alt=""`; raw `<img>` appears only in admin previews |
| Metadata title on every page | Pass (only the redirect-only legacy admin page has none) |
| Icon-only buttons have `aria-label` (header search, wishlist, cart, wishlist heart, etc.) | Pass |
| Form inputs labelled (`label`, `id` or `aria-label`) | Pass in sampled storefront and admin forms |
| One `<h1>` per main route; `<html lang="en-IN">` | Pass |
| Image URLs referenced in the DB (ProductImage, Category, Modification, ModificationImage, MediaAsset, Motorcycle, Brand logos, OrderItem) | 78 unique, 78 returned 200 |
| `/_next/image` optimizer on 5 sampled pages | 51 of 53 returned 200. The 2 failures (500/504) coincided with the machine losing DNS for `images.unsplash.com` mid-test (`ENOTFOUND` in the server log), not a code defect. |
| Responsive static review (360 px) | No `w-[NNNpx]` or `min-w-[...]` fixed widths in storefront components. Widest fixed utilities are skeleton blocks (`w-72`). The admin filter bar uses `min-w-52` with `flex-wrap`. No overflow risks identified. |

## 9. Performance

- Largest HTML: `/` 421 KB uncompressed in production (about 150 KB is the streamed RSC payload, mostly bike-selector data and image srcsets); gzip is served. Below the 500 KB threshold, tracked as BUG-08.
- N+1: no `await` inside loops in `src/services/**`. The two loops with queries are inside transactions (`placeDemoOrder`, cancel path of `updateOrderStatusAction`) and are bounded by cart size; see BUG-07.
- LCP: home hero image has `priority`; the Shop by Bike hero image has `priority` and `sizes="100vw"`.
- All storefront DB pages are `force-dynamic` as designed.

## 10. Bug list

| ID | Severity | Description | File | Status |
|---|---|---|---|---|
| BUG-01 | Medium | `.gitignore` pattern `.env*` also ignored `.env.example`, so the template would not be committed. | `.gitignore` | Fixed (`!.env.example`) |
| BUG-02 | Medium | Checkout and enquiry email fields rejected addresses with leading or trailing spaces (Zod 4 validates the format before `.trim()`), a common paste and autofill case that blocks ordering with a misleading error. | `src/validations/storefront.ts` | Fixed (trim and lowercase, then `pipe(z.email())`) |
| BUG-03 | Medium | 22 admin server actions accepted unvalidated bare arguments (record ids, toggles, `field`, `folder`). Guarded by role, but not Zod-validated as required. | `src/actions/admin/{catalog,content,crm,media,motorcycles,products}.ts`, `result.ts` | Fixed (`validId` plus argument checks) |
| BUG-04 | Low | Lint warning: unused `eslint-disable no-console` directive. | `prisma/seed.ts` | Fixed |
| BUG-05 | Low | Pages that call `notFound()` stream the Next default `<html id="__next_error__">` shell (no `lang`, no `<h1>` in static HTML). The correct 404 status is returned and the branded page renders client-side. Framework behaviour with streaming plus `force-dynamic`. | `src/app/(store)/**/page.tsx` | Open (no fix without restructuring) |
| BUG-06 | Low | Public actions `submitEnquiry`, `logWhatsAppEnquiry` and `placeDemoOrder` have no rate limiting or bot protection, so a script can fill the Enquiry and Order tables. Acceptable for a demo, must be added before production. | `src/actions/storefront.ts` | **Fixed (post-QA)** — per-IP sliding-window limits via `src/lib/rate-limit.ts`: 8 orders / 6 enquiries / 20 WhatsApp logs per 10 min. In-memory (per instance); use Redis/Upstash on multi-instance hosting. |
| BUG-07 | Low | `adjustStockAction` does read-then-write inside a transaction (lost update possible under concurrent edits); `placeDemoOrder` order number uses `count()+1` plus a 3-digit random suffix (rare collision returns a generic error); interactive transaction uses the default 5 s timeout, which a 50-line cart on a slow database could exceed. | `src/actions/admin/inventory.ts`, `src/actions/storefront.ts` | **Mostly fixed (post-QA)** — stock adjust now takes a `SELECT … FOR UPDATE` row lock; order numbers are time-based (no `count()` race). Default 5 s transaction timeout left as-is (cart capped at 50 lines). Re-verified: lint ✓, typecheck ✓, `next build` ✓. |
| BUG-08 | Info | Home page HTML is about 420 KB uncompressed (compressed on the wire). Not a failure, but the largest page. | `src/app/(store)/page.tsx` | Open |

## 11. Known limitations

- Testing was HTTP, SQL and static only. Server actions were reviewed in code and their schemas were exercised directly, but no action was invoked end to end, so no orders were created.
- Remote images come from `images.unsplash.com`; offline demos need network access (or Cloudinary/local uploads).
- Shop by Bike pagination across multiple pages was not exercised because the seeded data has at most 10 products per bike.
- All catalogue, compatibility, review and order data is sample data by design (`isSample`, DEMO MODE banners).
- Cart, wishlist and garage state lives in browser `localStorage`; it is not shared across devices.
- Not tested: real email, payments, Cloudinary uploads, cross-browser rendering, load or concurrency testing.

## 12. Manual test checklist (needs a human with a browser)

- [ ] Bike selector cascade: choose brand, model (enabled only after brand), year (enabled only after model); Go button disabled until complete; the URL becomes `/shop-by-bike/<brand>/<model>/<year>`; changing the brand resets model and year.
- [ ] Header Garage menu and Garage card: save a bike, reload, bike persists; remove it; "Shop for my bike" link works; works at 360 px.
- [ ] Shop with `?bike=` filter chip: remove the chip, results widen; year-switch pills on a bike page change the product set.
- [ ] Cart drawer: add from card and product page, quantity +/- limits (1 to 10), remove, subtotal, free-shipping progress at the 4999 threshold, focus trap and Esc to close.
- [ ] Checkout (demo): validation messages for bad PIN, phone and email (with trailing space accepted), place an order, confirm it shows in `/admin/orders` and stock drops in `/admin/inventory`; cancel the order in admin and confirm stock returns. Reseed afterwards (`npm run db:seed`) if you want a clean demo.
- [ ] Wishlist: heart toggle on cards and product page, `/wishlist` list, empty state.
- [ ] Product image gallery lightbox: open, arrow keys, swipe, Esc, focus returns to the trigger.
- [ ] Mobile menu (hamburger): opens, links navigate and close it, the bike selector inside works, scroll lock released on close.
- [ ] Search dialog (Ctrl+K): type two or more characters, results appear, Enter goes to `/shop?q=`, Esc closes.
- [ ] Contact and product enquiry forms: success and error toasts, WhatsApp buttons open WhatsApp (number "To be confirmed" until set in admin settings).
- [ ] Admin: login and logout, product create and edit with compatibility picker and image upload, motorcycle and brand CRUD, order status changes, settings save (ADMIN) and the denied toast for STAFF, password change.
- [ ] Visual pass at 360, 768 and 1280 px in a real browser: no horizontal scroll, announcement bar and footer wrap cleanly.
- [ ] Keyboard-only pass and a screen-reader spot check of the header, cart drawer and checkout form.
