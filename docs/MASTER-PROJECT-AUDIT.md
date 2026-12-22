# Onespot Automotive: master project audit

**Date:** 23 December 2026
**Type:** audit only. No source code, database, production setting or deployment was changed.
**Code audited:** `main` at `39383f3` (after the admin security release, PR #2)
**Live site:** https://onespot-automotive.vercel.app

Companion documents:
- [REMAINING-IMPLEMENTATION-ROADMAP.md](REMAINING-IMPLEMENTATION-ROADMAP.md): what to build, in what order
- [PRODUCTION-READINESS-CHECKLIST.md](PRODUCTION-READINESS-CHECKLIST.md): the gates before each launch step

---

## 1. Dashboard

| Measure | Result |
|---|---|
| Specialist audits run | **8 of 8 completed successfully** (none failed, none retried) |
| Feature rows assessed across the 8 reports | 214 |
| Unique features after merging cross-area duplicates | **185** |
| Fully implemented | **93** (50%) |
| Partially implemented | **44** (24%) |
| Missing | **48** (26%) |
| Critical findings | **2**: no online payment (ECO-1); 212 of 215 live products can't be bought (UX-1 / CAT-2) |
| High findings (deduplicated) | **15** |
| Launch blockers (see §4) | **10** |
| Quality gates | typecheck 0 errors · ESLint clean · Vitest 1,644 passed, 1 expected fail, 6 skipped · `next build` OK |

### Per-area results

| Area | Auditor | Features (I / P / M) | Highest severity | Area priority | Complexity |
|---|---|---|---|---|---|
| Security and infrastructure | `security-auditor` ✅ | 30 (21 / 6 / 3) | High (operational) | P0 (owner actions) | Medium |
| E-commerce and payments | `ecommerce-auditor` ✅ | 25 (11 / 4 / 10) | Critical | P0 | Large |
| Shipping and order operations | `shipping-auditor` ✅ | 25 (5 / 3 / 17) | High | P1 | Very Large |
| Catalogue and fitment | `catalogue-auditor` ✅ | 26 (18 / 7 / 1) | High | P1 (stock P0) | Medium code, Large data |
| Media and Cloudinary | `media-auditor` ✅ | 26 (13 / 7 / 6) | Medium | P2 | Medium |
| Social and external integrations | `integrations-auditor` ✅ | 22 (11 / 2 / 9) | High | P1 | Medium |
| Storefront UX and SEO | `ux-seo-auditor` ✅ | 35 (15 / 12 / 8) | Critical (conversion) | P1 | Medium |
| QA, performance and reliability | `qa-performance-auditor` ✅ | 25 (14 / 6 / 5) | High | P1 (CI is P0) | Medium |
| **Total** | | **214 rows (108 / 47 / 59)** | | | |

**Notes on the counts:**
- I = Implemented, P = Partial, M = Missing.
- The deduplicated figures (93 / 44 / 48) merge features that two or more auditors assessed. Examples are customer accounts (4 auditors), error monitoring (3), GST (3), order emails (3), policy pages (2), upload security (2) and order status transitions (2). Where the auditors disagreed on a status, the lower one was kept.
- "Implemented" means it exists in code and is used. It doesn't mean it is configured in production: for example, Resend is implemented but has no key in production.

### Overall verdict

- **The code base is healthy.** It passes every quality gate, has about 1,650 tests, and the security, checkout core, catalogue gating and image pipeline are well built. None of these need rebuilding.
- **What stands between the site and real trade is mostly not code.** It is business setup and data:
  - stock levels
  - prices
  - policies
  - contact details
  - a custom domain
  - GST registration details
  - payment and courier accounts
- **The code that is missing sits around those:** online payment, order notifications, shipment tracking, GST invoices, CI and monitoring, and SEO launch settings.

---

## 2. How the audit was run

- **Who:** 8 specialist agents ran in parallel, each with a fixed scope, and each was told to cite `file:line` or command output for every claim.
- **What the auditors could do:**
  - Read-only access to the repository.
  - Read-only `SELECT` queries on the local database only. The host was checked to be `localhost`; most runs used `default_transaction_read_only = on`.
  - A small number of public GET requests to the live site.
  - Only the QA auditor ran the build and the test commands.
- **What they could not do:** access the production database or Vercel settings, deploy, submit forms, place orders, or print secret values.
- **Proof nothing changed:** `git status --short` was identical before and after the QA run. The only files written outside the scratch folder are these 3 documents.
- **Checked by the project director:** after the reports came in, I checked the key findings directly in the source. Section 6 lists what was re-checked and how conflicting findings were settled.
- **The local database is not the production database.**
  - **Local:** 875 products, of which 558 are published. It is missing the 2 newest security migrations, so `AuditLog`, `AdminSession` and `RateLimit` don't exist locally.
  - **Production:** 391 products on 22 Dec, with 215 public, all Red Rooster. It has all 15 migrations.
  - Figures from the local database are labelled as local.

---

## 3. Findings by area

### 3.1 Security and infrastructure (`security-auditor`)

**Verified as implemented:**
- **Admin sign-in:**
  - passwords hashed with bcrypt (cost 12) and a password policy
  - database-backed sessions: 45 min idle, 8 h absolute, `__Host-` cookie
  - TOTP two-factor that can't be replayed, with AES-256-GCM encrypted secrets and hashed recovery codes
  - 8 roles and 33 permissions, denied by default; guards on all 45 admin pages and 3 admin API routes
  - a 10-minute re-authentication for risky actions (14 call sites)
  - a lock that protects the last Super Admin
- **Limits and logging:** login rate limits with a per-account hard cap, and an append-only audit log enforced by triggers.
- **Request protection:** a CSP with a nonce and `strict-dynamic`, plus the full security header set (both checked on the live site). Origin and CSRF checks, and a trusted client IP.
- **Uploads:** upload hardening, and an SSRF-safe remote fetch.
- **Secrets and migrations:** no secret file has ever been committed, and production migrations run only on production builds.

**Gaps:**
- the live Super Admin has no two-factor yet
- 5 unencrypted production database dumps are in `backups/`
- the live site connects to the database as the table owner, so the audit triggers can be dropped (F4)
- no error monitoring, and Resend and Upstash aren't set in production
- no retention or clean-up for sessions, audit IPs, reset tokens and rate-limit rows
- no bot challenge on checkout or the general enquiry form
- `main` is unprotected (free GitHub plan) and 2 collaborators have write access
- `npm audit`: 4 high advisories, all inside the Prisma CLI (`effect`, `mysql2`); low practical risk

### 3.2 E-commerce and payments (`ecommerce-auditor`)

**Verified as implemented:**
- **Cart:** a localStorage cart that is checked against the database after it loads.
- **Pricing on the server:** server-side repricing that ignores browser prices, and server-side shipping.
- **Stock:** atomic stock deduction inside one transaction.
- **Order rules:**
  - ECU and FuelX listings can be ordered as "supplied to order"
  - order rate limits: per IP, phone and email, and at most 3 open unpaid orders
  - a demo/real orders switch (needs re-authentication and is audited)
  - a status workflow that restocks on cancel
- **Payments in admin:** recording paid and refunded by hand (role-checked, re-authenticated, audited), and order history from the audit log.

**Gaps:**
- **No payment gateway at all.** Razorpay exists only as names in `.env.example`.
- **Production still runs the demo checkout.**
- **No GST** of any kind: no GSTIN, all 875 products have no rate, and there is no invoice.
- **No policy pages.** `/terms`, `/privacy`, `/shipping-policy` and `/refund-policy` are all 404 on the live site.
- **Unpaid orders hold stock forever.**
- **Orders can be duplicated:** there is no idempotency key, and the price shown can drift from the price charged.
- **Payments are a status only,** with no amount, method or reference recorded.
- **Order numbers:** they reuse the same time stamps every ~2.8 hours.

### 3.3 Shipping and order operations (`shipping-auditor`)

**Verified as implemented:**
- **Shipping fee:** a flat ₹149, free from ₹4,999, set in admin and recalculated on the server.
- **Admin order screens:** an order list with search, status and date filters and pagination, and an order detail page.
- **Order changes:** guarded status changes, cancellation that safely puts stock back, and recording payment and refunds by hand.

**Gaps:**
- **Shiprocket isn't built.** Only empty variable names exist.
- **No delivery checks or options:** no PIN-code serviceability check, no delivery estimate, no COD.
- **Nothing for couriers or tracking:**
  - no courier, AWB or tracking fields
  - no labels, pickup or tracking webhook
  - no customer tracking page
- **No paperwork or bulk tools:** no packing slip or invoice, no export, no bulk actions.
- **No customer messages at any stage,** and no product weights or dimensions.
- **A shipped or delivered order can be cancelled and restocked** (SHP-1).

### 3.4 Catalogue and motorcycle fitment (`catalogue-auditor`)

**Verified as implemented:**
- **Data model:** the product, variant, category and brand model, with two-level categories.
- **Imports and checks:**
  - an idempotent staged Red Rooster import with conflict detection
  - PowerTRONIC PDF provenance
  - a V3/V4 generation gate
  - duplicate-fitment review and an evidence model
- **Publishing and prices:** one shared publish gate, price approval with a full `PriceChangeLog` (1,827 rows), and bulk "approve" blocked for ECU listings.
- **Images and stock:** image-permission gating and the stock model (including supplied-to-order).
- **Clean-up and claims:** CSV export with a formula guard, no demo data left, and no dealer-status claims.
- **Prices are exact against every source:** PowerTRONIC 173/173, FuelX 306/306, Red Rooster 439/439.

**Gaps:**
- **Fitment data quality:**
  - 0 of 640 compatibility rows are verified, and 434 have no years, which today matches every year
  - 23 older Royal Enfield exhausts are linked to the current Bullet 350
- **Motorcycle database:**
  - 24 placeholder motorcycles with year 2026
  - seed models start later than their fitments
  - 17 Race Dynamics manufacturers have no models
- **Stock and prices:**
  - Red Rooster stock: 3 in stock, 210 at zero
  - 177 ECU listings have no price
  - FuelX and new PowerTRONIC data isn't on production
- **Descriptions:** 151 Red Rooster descriptions carry unverified performance claims.
- **Product range:** 8 of 10 main categories and 22 of 24 listed brands have no products.

### 3.5 Media and Cloudinary (`media-auditor`)

**Verified as implemented:**
- **Uploads:**
  - signed server-side uploads to Cloudinary, refused on Vercel when Cloudinary isn't configured
  - magic-byte, file-name, polyglot, pixel-count and size checks
  - JPEG metadata stripped
- **Supplier images:** an SSRF-safe, deduplicated supplier image import.
- **Allowed image sources:** an allow-list that covers only our own Cloudinary account (checked live: another account gets 400).
- **Storefront:**
  - `next/image` with `sizes` on every storefront image
  - only permission-cleared images are shown
  - a placeholder when there's no photo
- **Admin media library:** with an in-use guard on delete.
- **All 640 referenced image URLs return 200.**

**Gaps:**
- **Images added by hand have no provenance.** A stock Unsplash URL passes the publish gate.
- **Removing every image only unpublishes ECU listings;** any other product stays published.
- **39 PowerTRONIC V4 cards show a placeholder.** A family photo exists, but the shared card query doesn't use it.
- **Images are transformed twice,** by Cloudinary and again by Vercel, which affects cost.
- **Admin thumbnails load originals** of up to 3.9 MB.
- **The media library is thin.** It shows only 3 of about 590 assets, and has no paging, search, "where used" view or orphan clean-up.

### 3.6 Social and external integrations (`integrations-auditor`)

**Verified as implemented:**
- **WhatsApp:** click-to-chat on about 15 surfaces, with pre-filled messages.
- **Email:** a Resend sender, used for admin password resets and security alerts.
- **Enquiries:** stored in the database and rate-limited.
- **Social and rate limits:** social link settings, and optional Upstash rate limiting.

**Gaps:**
- **No WhatsApp number on the live site.** Every button opens WhatsApp's share screen with no recipient, and the admin hint about this is wrong.
- **10-digit numbers aren't given a country code.**
- **No email goes to the owner or the customer** for any order or enquiry.
- **No honeypot on the general enquiry form,** and WhatsApp taps count as "new enquiries".
- **Nothing from Google or Instagram:** no Google Maps, Google reviews or Instagram feed, and no LocalBusiness structured data.
- **Resend needs a domain you own.** The `vercel.app` address can't be verified.

Official-documentation findings (checked 23 Dec 2026), with my recommendation for each:

| Option | What the docs say | Recommendation |
|---|---|---|
| Places API reviews | Shows at most 5 reviews; reviews may not be stored; billed after the first 1,000 a month | Not worth the cost for now |
| Business Profile API | Needs a profile verified for 60+ days and an approved access request | Not usable yet |
| Instagram API with Instagram Login | Works for your own professional account without App Review; tokens last 60 days and can be refreshed | Optional later; start with links and a hand-picked gallery |
| WhatsApp Cloud API | Needs Meta verification, approved templates and customer opt-in, and is charged per message | Later; email and click-to-chat cover the need for now |

### 3.7 Storefront UX and SEO (`ux-seo-auditor`)

**Verified as implemented:**
- **Navigation:** a header with a skip link and landmarks, and a mobile menu with the garage.
- **Search:** a search dialog (Ctrl+K).
- **Product pages:**
  - an accessible gallery
  - a buy box with variants
  - an enquiry form and WhatsApp
  - a compatibility block
  - reviews display
- **Shop by Bike and buying:** Shop by Bike by brand, model and year, the cart drawer with a free-shipping bar, and a wishlist.
- **SEO and accessibility:**
  - titles and descriptions on every page
  - robots.txt
  - alt text
  - focus and reduced-motion styles

**Gaps:**
- **212 of 215 live products show "Out of stock".**
- **Listing bugs:**
  - brand pages stop at 48 products
  - the shop sort is unstable, so products repeat or vanish between pages
  - the "In stock" filter is wrong for supplied-to-order items
  - brand pages show "Home > Home"
- **Search-engine settings:**
  - no canonical URLs on products, shop, categories or bike pages
  - noindex is hard-coded
  - shop and brand pages use the site's default Open Graph tags
  - the sitemap leaves out brand and bike pages
- **Placeholder content on the live site:** "To be confirmed" contact details, a map placeholder, stock photos on the About page, and "sample brand range" text.
- **Not saved and not built:** the motorcycle confirmation isn't saved with the order. Customer accounts, order tracking, Build Your Bike, comparison and bundles don't exist.

### 3.8 QA, performance and reliability (`qa-performance-auditor`)

**Verified as implemented:**
- typecheck, lint, unit and regression tests (30 files) and the production build all pass
- strong business-rule coverage: checkout, stock, guards, MFA, uploads, visibility, PowerTRONIC and FuelX
- request IDs
- production-only migrations
- seed and destructive-script guards
- image optimisation
- basic accessibility

**Gaps:**
- **No CI.** There's no `.github/`.
- **No browser (E2E) tests,** and no error monitoring, analytics or uptime checks.
- **The real-database security tests are skipped by default.**
- **Every page is `force-dynamic` with no data caching,** so time to first byte on the live site is 300–550 ms.
- **The PowerTRONIC brand page is 2.47 MB and takes 1.66 s.**
- **Search loads every price on each keystroke.**
- **`/api/search` returns an unhandled 500 when the database fails.**
- **The site's servers run in `lhr1` (London)** for a Pune store.

---

## 4. Launch blockers

These must be cleared before the step named in the last column:

| # | Blocker | Evidence | Blocks |
|---|---|---|---|
| B1 | Super Admin has no two-factor (SEC-1) | Release record; `guards.ts:16` | Safe operation today |
| B2 | 5 plaintext production dumps with customer data (SEC-2) | `backups/` listing | Safe operation today |
| B3 | 212 of 215 live products are out of stock (UX-1 / CAT-2) | Live `/shop?availability=in-stock` shows 3 | Any real sales |
| B4 | No WhatsApp number or real contact details (INT-1, UX-10) | `whatsapp.ts:18-21` (checked); live `/contact` shows "To be confirmed" | Any real sales or enquiries |
| B5 | No policy pages and no consent at checkout (ECO-2 / UX-11) | Live 404s | Real orders and Razorpay onboarding |
| B6 | No order or enquiry notifications to the owner or customer (INT-4 / SHP-2) | `sendEmail` has no order call site | Real orders |
| B7 | Unpaid orders hold stock with no expiry (ECO-4 / SEC-6) | `checkout.ts:241-265`; no cron route | Turning demo mode off |
| B8 | Shipped or delivered orders can be cancelled and restocked (SHP-1) | `validations/admin.ts:208-209` (checked) | Real dispatch |
| B9 | No GST rates, GSTIN or invoices (ECO-3 / CAT-7) | All 875 products have no rate; no GSTIN field | Paid orders (online or offline at scale) |
| B10 | No payment gateway (ECO-1) | No Razorpay code | Online payments |

Dependencies that aren't code:
- **A custom domain:** needed for Resend, Search Console and the Business Profile.
- **GST registration and a CA's answers:** for B9.
- **Razorpay KYC:** for B10, and it needs B5 first.
- **A Shiprocket account:** for automated dispatch.

---

## 5. Consolidated findings register (deduplicated)

Merged IDs are shown as `A = B`. Severity follows the higher of the auditors' ratings.

### Critical
| ID | Finding | Area |
|---|---|---|
| ECO-1 | No online payment gateway; live checkout is in demo mode | Payments |
| UX-1 = CAT-2 | 212 of 215 live products are out of stock, so the cart is almost unusable | Catalogue / UX |

### High
| ID | Finding |
|---|---|
| SEC-1 | Live Super Admin has no two-factor; whoever signs in first sets the authenticator |
| SEC-2 | Plaintext production dumps containing customer data in `backups/` |
| ECO-2 = UX-11 | No terms, privacy, refund, shipping or returns pages, and no checkout consent |
| ECO-3 = CAT-7 | No GST rates, GSTIN, tax snapshot on orders or invoice; GST changes not logged |
| SHP-1 = ECO-8 | Shipped or delivered orders can be cancelled and restocked |
| SHP-2 = INT-4 | No order or enquiry notifications to the customer or owner |
| INT-1 | No WhatsApp number in production; buttons open the share screen |
| CAT-1 | Fitment rows with no years match every year; 23 mislinked Royal Enfield exhausts |
| UX-2 | Brand pages capped at 48 products with no pagination |
| UX-6 | No canonicals; filter, variant and year URLs would be indexed as duplicates |
| UX-7 = QA-13 | noindex hard-coded; preview deploys would use their own host |
| QA-1 | No CI and no E2E tests |
| QA-2 = SEC-14 = INT-9 | No error monitoring; production errors only reach Vercel logs |

### Medium
| ID | Finding |
|---|---|
| SEC-3 | Live site connects as the table owner, so audit triggers can be dropped (F4) |
| SEC-4 | `.env.vercel-admin` on disk holds the current admin passwords (delete after the owner's first sign-in) |
| SEC-5 | `main` unprotected; 2 write collaborators; deploys by hand from a local tree |
| SEC-6 = ECO-4 | Bots can reserve stock with unpaid orders; no expiry; no bot challenge |
| ECO-5 | No idempotency key, so two tabs or a retried request create duplicate orders |
| ECO-6 | Total on the button can differ from the total charged, without a warning |
| ECO-7 | Payment stored as a status only, with no amount, method, reference or date |
| SHP-3 | Flat national fee; no weight or zone basis; no serviceability check |
| INT-2 | Admin hint says an empty WhatsApp number disables the buttons (it doesn't) |
| INT-3 | A 10-digit number without 91 builds a wrong-country WhatsApp link |
| INT-5 | No honeypot on the general enquiry form |
| INT-8 | CSP will block Maps, Instagram and analytics until each is allowed explicitly |
| UX-3 | Shop sort has no tiebreaker, so products repeat or vanish between pages (checked) |
| UX-4 = CAT-9 | "In stock" filter hides supplied-to-order listings (checked) |
| UX-5 | Duplicate "Home" breadcrumb on brand pages (checked) |
| UX-8 | Open Graph and Twitter tags fall back to site defaults on several pages |
| UX-10 | Placeholder or sample copy live ("To be confirmed", map placeholder, sample brand text) |
| UX-12 | Motorcycle confirmation isn't saved on the cart line or order |
| UX-13 = QA-6 | Every page dynamic and uncached; 3 layout queries per page; large header payload |
| QA-3 | `/api/search` has no try/catch, so a database or limiter failure gives a 500 |
| QA-4 | PowerTRONIC brand page is 2.47 MB with 347 cards |
| QA-5 | Each search loads every public price to work out price bounds |
| CAT-3 | 24 placeholder motorcycles; 82 published products only fit inactive bikes; seed years too narrow |
| CAT-4 | 151 descriptions with unverified performance claims; the flag doesn't block publishing |
| CAT-5 | Local and production differ (Helmet and T-shirt; staged rows marked PUBLISHED with no product) |
| CAT-6 | 177 unpriced ECU listings; 3 open duplicate pairs |
| MED-1 | Images added by hand have no provenance; Unsplash passes the publish gate |
| MED-2 | Removing every image keeps a non-ECU product published (checked: `products.ts:258`) |
| MED-3 | 39 PowerTRONIC V4 cards show a placeholder though a family photo exists (checked: `catalog.ts:83-101`) |
| MED-4 | Double image transformation (Cloudinary plus Vercel optimizer), which costs more |

### Low and info (summary)

**Security:**
- SEC-7: Upstash isn't set, so every search writes to Postgres.
- SEC-8: alert emails are silent.
- SEC-10: an attacker can trigger the per-account lockout. This was an accepted design.
- SEC-11: Prisma CLI advisories.
- SEC-12: a missing `sslmode` only produces a warning.
- SEC-13: there is no retention policy.
- SEC-15: HSTS has no `preload`.

**Payments and orders:**
- ECO-9: PAID can go back to UNPAID without re-authentication.
- ECO-10: order numbers can repeat.
- ECO-11: a race on the unpaid-order cap.
- ECO-12: the state field isn't validated.
- ECO-13 = SHP-4: `salesCount` isn't reversed on cancel.
- ECO-15: the `Cart` schema is unused.

**Shipping:**
- SHP-5: no "refund owed" flag.
- SHP-6: order search is too narrow.
- SHP-8: no lead time for supplied-to-order items.

**Integrations:**
- INT-6: WhatsApp taps are counted as NEW enquiries.
- INT-7: enquiries are linked to customers by an unverified email.
- INT-10: no email retry.
- INT-12: a custom domain is needed.

**Storefront:**
- UX-9: 404 pages have no site header or footer.
- UX-14: content stays hidden until JavaScript runs.
- UX-15: tap targets, contrast and headings.
- UX-16: search uses substring matching only.
- UX-17: 12 brand pages are empty.

**QA and performance:**
- QA-7: a free-shipping threshold of 0 gives NaN.
- QA-8: CSV formula injection in list cells (a known `it.fails` test).
- QA-9: `error.tsx` mentions the "demo database", and there is no `global-error`.
- QA-10: no index on `salesCount`.
- QA-11: no database pool maximum.
- QA-12: the server region is London.
- QA-14: migrations should be written in expand-then-contract steps.
- QA-15: framer-motion loads on every page.

**Catalogue:**
- CAT-8: duplicate product names.
- CAT-10: SKU quality.
- CAT-11: `sync-brands.ts` has no remote guard.
- CAT-12: an import batch is stuck as RUNNING.
- CAT-13: FuelX provenance fields are empty.

**Media:**
- MED-5: admin loads original images.
- MED-6: revoked images stay public.
- MED-7: no orphan clean-up.
- MED-8: media library paging and wording.
- MED-9: the account name is hard-coded.
- MED-10: bulk uploads may time out.
- MED-11: alt text.
- MED-12: metadata is stripped from JPEG only.
- MED-13: `priority` is deprecated.
- MED-14 = CAT-15: Unsplash stock imagery.

**Out-of-date docs:** SHP-7, ECO-14, INT-11, MED-15, CAT-14.

---

## 6. Conflicts settled and findings re-checked by the project director

| Topic | Auditor statements | Resolution |
|---|---|---|
| `MFA_ENCRYPTION_KEY` in production | security-auditor: UNVERIFIED (SEC-9) | **Settled: it is set.** It was added to Vercel Production during the 22 Dec release. SEC-9 is closed. |
| `.env.vercel-admin` | security-auditor: stale file, delete it (SEC-4) | **Corrected.** It holds the current random passwords for the two admin accounts, which the owner needs for the first live sign-in. Delete it only after the owner has signed in, changed the password and moved it to a password manager. |
| Old sample passwords in git history | security-auditor: could let someone take over the Super Admin | **Lower risk.** The production accounts were given random passwords on 26–27 Nov, not the samples. The real risk is the missing two-factor, which stays High. |
| Demo mode | integrations-auditor: "real orders are on (demoMode off)" | **Corrected.** That describes the local database. Production is in demo mode: the live `/checkout` shows "Demo checkout", as two other auditors confirmed. |
| 39 PowerTRONIC V4 listings without photos | catalogue-auditor: allowed by the gate using family photos; media-auditor: cards show a placeholder | **Both are right.** The gate and the PowerTRONIC pages use the family photo. The shared card builder (`catalog.ts:83-101`, checked) uses only the product's own images, so shop, search and category cards show a placeholder. |
| CI as a "required check" on `main` | qa-performance-auditor recommends it | **Partly possible.** Required status checks and branch protection on a private repo need GitHub Pro (confirmed by the 403 on 23 Dec). CI can still run on every push and PR. |
| Shipped-order cancellation | shipping-auditor SHP-1 and ecommerce-auditor ECO-8 | **The same bug.** Checked at `validations/admin.ts:208-209`. |

Re-checked in the source by the director:
- SHP-1 (`validations/admin.ts:204-211`)
- ECO-10 (`checkout.ts:40-45`)
- INT-1 (`whatsapp.ts:18-21`)
- UX-2 (`brands/[slug]/page.tsx:33`)
- UX-3 and UX-4 (`catalog.ts:421-448`)
- UX-5 (both brand pages pass "Home")
- MED-2 (`products.ts:258`)
- MED-3 and the card builder (`catalog.ts:83-101`)
- CAT-1 (`catalog-filters.ts:39-48`)

All are confirmed.

## 7. Still unverified (no production access during the audit)

- The role and `sslmode` of the production `DATABASE_URL`, and the Neon region.
- Whether Upstash, Resend and `SECURITY_ALERT_EMAIL` are set in production. They aren't according to the release record, but this wasn't re-checked.
- Production image coverage and the 2 security migrations' data. Production counts come only from the 22 Dec release record and public pages.
- Vercel image-optimisation and Cloudinary quota usage.
- Migration drift: `prisma migrate diff` needs a shadow database, which isn't configured.
- Exact Indian prices for WhatsApp Cloud API messages, and Resend free-tier limits.
