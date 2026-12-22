# Onespot Automotive: remaining implementation roadmap

**Date:** 23 December 2026
**Built from:** the 8 specialist audits consolidated in [MASTER-PROJECT-AUDIT.md](MASTER-PROJECT-AUDIT.md). Finding IDs (SEC-, ECO-, SHP-, CAT-, MED-, INT-, UX-, QA-) refer to that document.

**Status: proposal only.** Nothing here has been implemented. Every phase needs the owner's approval before work starts, and every production step (deploy, migration, data import, settings) needs its own approval.

Rules that apply to every phase:
- Work on a feature branch, with reviewable commits and a PR into `main`.
- Write additive migrations only.
- Never reset or run destructive commands on the production database.
- Take a backup before any production data change.
- Never invent prices or claim dealer status.
- Never commit secrets.
- Don't rebuild what already works: checkout core, admin security, catalogue gate and image pipeline all stay.

How to read the tables:
- **Priority:** P0 is needed before the next launch step; P4 is nice to have.
- **Size:** S = up to a day, M = 2–4 days, L = 1–2 weeks, VL = more than 2 weeks.

---

## Recommended sequence at a glance

| Phase | Goal | Mainly | Can start |
|---|---|---|---|
| 0 | Owner actions and decisions | Owner | Now |
| 1 | Quick bug fixes | Code (S) | Now |
| 2 | Safety net: CI, monitoring, tests | Code (S–M) | Now, in parallel with 1 |
| 3 | Ready for real orders (pay on confirmation, demo off) | Code (M) plus owner content | After Phase 0 items 0.3–0.6 |
| 4 | Catalogue data quality and production release | Data plus small code | After 0.4 and 0.8 |
| 5 | Search engine launch | Code (M) | After 0.5 (domain) and Phase 3 |
| 6 | Online payments and GST invoices | Code (L) plus accounts | After Phase 3, 0.7 and 0.9 |
| 7 | Shipping automation (Shiprocket) | Code (L–VL) | After Phase 3 and product weights |
| 8 | Security and infrastructure hardening | Config plus code (S–M) | Any time; 8.1 soon |
| 9 | Performance and media | Code (M) | Any time after Phase 2 |
| 10 | Growth features | Code (L–VL) | After launch |

**Dependency chain:**
- **Domain (0.5):** needed for Resend email (3.4), then the owner and customer emails, then real orders.
- **Policy pages (3.1):** needed for Razorpay KYC (0.9), then online payment (Phase 6).
- **GST answers (0.7):** needed for the GST model and invoice (6.1), then online payment.
- **Product weights and dimensions (7.1):** needed for Shiprocket rates (7.2), then Shiprocket dispatch (7.3).
- **Shipment fields (3.6):** needed for the "shipped" email (3.4) and for Shiprocket (7.3).

---

## Phase 0: owner actions and decisions (no code)

| # | Action | Clears | Priority |
|---|---|---|---|
| 0.1 | **Sign in to the live admin** as `admin@onespot.demo` using the password in `.env.vercel-admin`. Set up two-factor, save the recovery codes offline and change the password. Then move the passwords to a password manager and delete `.env.vercel-admin`. Do the same for the staff account, or disable it. | SEC-1, SEC-4 | **P0, today** |
| 0.2 | **Approve encryption of the 5 production dumps** in `backups/`. I can then encrypt them with `scripts/security/backup-encrypt.ps1` (gpg asks for your passphrase), test the restore, and delete the plaintext files. | SEC-2 | **P0, today** |
| 0.3 | **Decide the stock policy for Red Rooster items:** enter real stock counts, or treat them as "supplied to order" like the ECU listings (this needs code item 3.9). | UX-1, CAT-2 | **P0** |
| 0.4 | **Supply business details:** WhatsApp number (with 91), phone, email, address, opening hours, Instagram, Facebook and YouTube links. Enter them in Admin → Settings. | INT-1, UX-10 | **P0** |
| 0.5 | **Buy or connect a custom domain** (for example `onespotautomotive.in`) and point it at Vercel. Needed for email, Search Console and Google Business Profile. | INT-12 | **P0** |
| 0.6 | **Provide policy content:** returns window, cancellation rules, delivery areas and times, refund method, warranty and fitment disclaimer, and a grievance contact. Have a lawyer review the privacy and terms pages. | ECO-2, UX-11 | **P0** |
| 0.7 | **GST:** GSTIN and legal name. Ask your CA for HSN codes and rates per category, and whether prices include GST. | ECO-3, CAT-7 | P1 |
| 0.8 | **Catalogue decisions:**<br>• prices for the 177 unpriced ECU listings<br>• the 3 duplicate pairs and the CB 350 (2025) review<br>• whether the Red Rooster Helmet and T-shirt belong in the store<br>• approval for the FuelX/PowerTRONIC production release | CAT-5, CAT-6 | P1 |
| 0.9 | **Start Razorpay onboarding:** PAN, GSTIN, bank account, and the live site with policy and contact pages. Use test keys first. | ECO-1 | P1 |
| 0.10 | **Decide later:** a Shiprocket account and pickup address; COD or prepaid only; GitHub Pro for branch protection (or a fork-and-PR workflow for collaborators); whether to set up Google Business Profile. | SHP-3, SEC-5 | P2 |

---

## Phase 1: quick bug fixes (one branch; about 2–3 days in total)

All items are Small and independent, with tests added for each.

| # | Fix | ID | Priority |
|---|---|---|---|
| 1.1 | Block cancelling once an order has shipped. Add a "Returned / RTO" status that restocks only when the goods are received. Also undo `salesCount` on cancel. | SHP-1, SHP-4 | P1 |
| 1.2 | Make an empty WhatsApp number hide the buttons or point to `/contact`. Add 91 to 10-digit Indian numbers automatically. Fix the admin hint. | INT-2, INT-3 | P0 |
| 1.3 | Add pagination to brand pages. | UX-2 | P1 |
| 1.4 | Add an `id` tiebreaker to every shop sort. | UX-3 | P1 |
| 1.5 | Make the "In stock" filter count supplied-to-order items as available. | UX-4, CAT-9 | P1 |
| 1.6 | Remove the duplicate "Home" breadcrumb. | UX-5 | P2 |
| 1.7 | Use the generation's family photo as a fallback on shop, search and category cards. | MED-3 | P1 |
| 1.8 | Re-run the publish rules after image edits for every product, not only ECU listings. | MED-2 | P1 |
| 1.9 | Show "years not specified" for fitment rows with no years, instead of the model's range. | CAT-1 (display part) | P1 |
| 1.10 | Add a try/catch to `/api/search`. Reword `error.tsx` (no "demo database") and add `global-error.tsx`. Guard against a free-shipping threshold of 0. | QA-3, QA-9, QA-7 | P1 |
| 1.11 | Add a honeypot to the general enquiry form. Stop WhatsApp taps from counting as NEW enquiries. | INT-5, INT-6 | P1 |
| 1.12 | Require re-authentication for PAID → UNPAID and log it as a WARNING. Replace the order number with a database sequence. Validate the state against the Indian states list. | ECO-9, ECO-10, ECO-12 | P2 |
| 1.13 | Fix the CSV list-cell escaping and flip its `it.fails` test to pass. Add the `--allow-remote` guard to `prisma/sync-brands.ts`. | QA-8, CAT-11 | P3 |
| 1.14 | Add a not-found page inside the store layout. | UX-9 | P2 |

---

## Phase 2: safety net (can run alongside Phase 1)

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 2.1 | GitHub Actions on every push and PR: typecheck, lint, Vitest, build. Required checks need GitHub Pro (0.10); until then, check the run before merging or deploying. | QA-1 | **P0** | S |
| 2.2 | Run the real-database security suite in CI against a throwaway Postgres. Add a concurrency test that checks two orders can't oversell the same stock. | QA-1 | P1 | S |
| 2.3 | Sentry: server, client and `onRequestError`. Update the CSP `connect-src`. Add an uptime check on `/` and `/api/search`. | QA-2, SEC-14, INT-9 | P1 | M |
| 2.4 | Playwright smoke tests: browse, cart, demo checkout, admin sign-in with a test TOTP, order list. | QA-1 | P2 | M |

---

## Phase 3: ready for real orders (pay on confirmation, then switch demo off)

**Gate:** Phase 0 items 0.3–0.6 are done, and Phases 1 and 2.1 are merged.

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 3.1 | Policy pages (terms, privacy, cancellation and refund, shipping and delivery, returns, warranty and fitment disclaimer), linked in the footer and at checkout, plus a consent checkbox | ECO-2, UX-11 | **P0** | S (code) |
| 3.2 | Auto-cancel unpaid orders after N hours and put the stock back (Vercel Cron). Cap the total quantity per order. | ECO-4, SEC-6 | **P0** | M |
| 3.3 | An idempotency key per checkout. A "price changed, please review" check when the server total differs from the total shown. | ECO-5, ECO-6 | P1 | S |
| 3.4 | Set up Resend with the custom domain. Send owner alerts for new orders and enquiries. Send customer emails for order received, confirmed, shipped (with tracking), cancelled and refunded. | SHP-2, INT-4, SEC-8 | **P0** | M |
| 3.5 | A payment ledger (amount, method, reference, date). Warn about a refund owed when a paid order is cancelled. | ECO-7, SHP-5 | P1 | M |
| 3.6 | Manual shipment fields on orders: courier, AWB, tracking URL, shipped and delivered dates. | SHP-1 follow-up | P1 | S |
| 3.7 | Save the confirmed motorcycle on the cart line and the order item, and show it at checkout and in admin. | UX-12 | P1 | M |
| 3.8 | A guest order-status page: order number plus phone or email, rate-limited. | ECO, SHP, UX | P2 | M |
| 3.9 | If the owner chooses it in 0.3: a "supplied to order" option for non-ECU items, plus a bulk stock CSV import. | CAT-2, UX-1 | **P0** | M |
| 3.10 | A bot challenge (Turnstile) on checkout and enquiries, added only if the honeypot isn't enough. Needs a CSP update. | SEC-6 | P2 | S |
| 3.11 | Admin order tools: payment-status filter, search by phone or PIN code, CSV export, packing slip. | SHP-6 | P2 | M |

**Release step (needs your approval):** turn off demo mode in production, after the checklist §3 gate in PRODUCTION-READINESS-CHECKLIST.md.

---

## Phase 4: catalogue data quality and production release

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 4.1 | Clean up Red Rooster fitment data. Work out years from titles, and split the older UCE Royal Enfield models from the newer J-platform ones. Review the 23 Bullet 350 mismatches and the 59 rows inferred from tags. Stop rows with no years from matching across platforms. | CAT-1 | P1 | M |
| 4.2 | Motorcycle database: correct the 24 placeholder models and activate them; widen the seed start years; add models for the 17 makes not covered. | CAT-3 | P1 | M |
| 4.3 | Reword or attribute the 151 performance claims, and make the claims flag block publishing. | CAT-4 | P1 | S–M |
| 4.4 | Enter the 177 owner prices and decide the duplicates, then publish through the existing gate. Add a photo strategy for the 81 MULTIPLE_VERSIONS listings. | CAT-6 | P1 | S |
| 4.5 | FuelX and PowerTRONIC production release, following the runbook in `docs/POWERTRONIC-FUELX-REPORT.md` §14: backup, then approval, then the CLI steps with `--allow-remote`. | CAT (Missing) | P1 | M |
| 4.6 | Reconcile local and production: Helmet and T-shirt, orphan staged rows, the stuck import batch. | CAT-5, CAT-12 | P2 | S |
| 4.7 | Record image provenance for images added by hand (own photo, supplier with permission, or stock), and stop Unsplash images counting toward the publish gate. | MED-1 | P1 | M |
| 4.8 | Bulk edit and CSV import for general products (price, stock, category). Allow evidence to be edited and removed. | CAT (Partial) | P2 | M |
| 4.9 | Low items: SKU clean-up, renaming duplicate titles, FuelX provenance fields. | CAT-8, CAT-10, CAT-13 | P3 | S |

---

## Phase 5: search engine launch

**Gate:** custom domain live (0.5), real content (0.4, 0.6), and Phase 3 released.

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 5.1 | Drive noindex from an environment variable, and always noindex when `VERCEL_ENV !== "production"`. Make sure `NEXT_PUBLIC_SITE_URL` is set to the custom domain. | UX-7 | P1 | S |
| 5.2 | Canonical URLs on products, shop, categories, brands and bike pages. noindex,follow on filtered, sorted and search pages. Canonical bike-year pages to the model. noindex empty brand pages. | UX-6, UX-17 | P1 | M |
| 5.3 | Open Graph and Twitter tags per page. BreadcrumbList structured data. Organization/AutoPartsStore with the real address and `sameAs` links. aggregateRating only from real reviews. | UX-8 | P1 | S–M |
| 5.4 | Sitemap: add brands with products, `/brands`, `/shop-by-bike`, bike pages and image entries. Drop empty categories. | UX (sitemap) | P2 | S |
| 5.5 | Google Search Console (verify the domain, submit the sitemap). Add "Open in Google Maps" and "Review us on Google" links. | INT (Maps) | P2 | S |

---

## Phase 6: online payments and GST invoices

**Gate:** Phase 3 released, GST answers (0.7), Razorpay KYC approved (0.9).

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 6.1 | GST: GSTIN in settings; HSN and rate per product or category; a tax snapshot on each order line; CGST and SGST for Maharashtra, IGST for other states; a sequential invoice per financial year (16 characters or fewer) as a printable page or PDF; GST changes logged; "incl. GST" text where the CA confirms it | ECO-3, CAT-7 | **P0** for payments | L |
| 6.2 | Razorpay:<br>• create the order on the server<br>• open Checkout.js with only the server's `order_id`<br>• verify the HMAC signature in constant time<br>• `/api/webhooks/razorpay` with a raw-body signature check and idempotent event handling<br>• `Payment` and `Refund` tables<br>• test mode first | ECO-1 | **P0** for payments | L |
| 6.3 | CSP and Permissions-Policy entries for the Razorpay domains | SEC (Razorpay) | P0 for payments | S |
| 6.4 | Refunds through the Razorpay API from admin, using the existing `payments.refund` permission and re-authentication | ECO-8 | P1 | M |
| 6.5 | Daily reconciliation against Razorpay payments and settlements, with a finance CSV export | ECO (Missing) | P2 | M |

**Release step (needs your approval):** live Razorpay keys, after the checklist §4 gate.

---

## Phase 7: shipping automation (Shiprocket)

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 7.1 | Product weight, length, breadth, height and HSN, with a plan to fill them in across the catalogue | SHP (Missing) | P2 | M |
| 7.2 | Shiprocket phase 1: a token client that refreshes; PIN-code serviceability and an honest delivery estimate at checkout; courier rates or a zone fallback (free-shipping threshold kept as a policy) | SHP-3 | P2 | L |
| 7.3 | Shiprocket phase 2: create the order after payment or confirmation; assign the AWB; book pickup; label and manifest from admin; cancel; tracking webhook (with token check) that syncs status; RTO and NDR handling | SHP (Missing) | P2 | VL |
| 7.4 | A lead-time field for supplied-to-order items, and low-stock alerts to the owner | SHP-8 | P3 | S |
| 7.5 | COD, if the owner chooses it: a surcharge and an RTO-risk policy | SHP (Missing) | P3 | M |

---

## Phase 8: security and infrastructure hardening

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 8.1 | A least-privilege `onespot_app` database role on Neon, tested on a Neon branch first. The runtime `DATABASE_URL` uses it; migrations keep the owner role. | SEC-3 (F4) | P1 | M |
| 8.2 | Upstash Redis for rate limits, which takes the writes off Postgres | SEC-7 | P1 | S |
| 8.3 | Deploy only from a reviewed, clean, tagged commit. Review `git log origin/main` before every deploy. Use a fork-and-PR workflow for collaborators, or GitHub Pro. | SEC-5 | P1 | S |
| 8.4 | Force a password change at sign-in for passwords that predate the policy. Make a missing `sslmode` fatal in production. | SEC-12 | P2 | S |
| 8.5 | Clean-up jobs for sessions, reset tokens and rate-limit rows. A written audit-log retention policy (DPDP Act). | SEC-13 | P3 | M |
| 8.6 | Watch for a Prisma 7.x patch for the CLI advisories. Add HSTS `preload` once the domain is final. | SEC-11, SEC-15 | P4 | S |

---

## Phase 9: performance and media

| # | Work | ID | Priority | Size |
|---|---|---|---|---|
| 9.1 | Cache settings, categories, bike brands and catalogues across requests, refreshed by tags from admin actions. Slim the header payload. Set the database pool maximum. | UX-13, QA-6, QA-11 | P2 | M |
| 9.2 | Paginate or group the PowerTRONIC brand page (2.47 MB). Remove the full price scan from search. | QA-4, QA-5 | P2 | M |
| 9.3 | Run the site's servers in the same region as the database (for example `bom1` with a Mumbai or Singapore Neon database). Confirm the Neon region first. | QA-12 | P3 | S |
| 9.4 | Add a Cloudinary loader with `f_auto,q_auto` (or keep the Vercel optimizer and watch usage). Turn on AVIF. Show small thumbnails in admin. | MED-4, MED-5 | P2 | M |
| 9.5 | Media library: paging, search, a "where used" view, imported images listed, correct delete wording. Reconcile with Cloudinary and delete revoked files, with `invalidate`. | MED-6, MED-7, MED-8 | P3 | M |
| 9.6 | Load framer-motion lazily, or use CSS animations. Content visible without JavaScript. Accessibility polish: tap targets, contrast, headings. | QA-15, UX-14, UX-15 | P3 | S |
| 9.7 | Alt text clean-up, metadata stripping for every image format, `priority` replaced by `preload`, the account name taken from an environment variable, chunked bulk uploads | MED-9 to MED-13 | P4 | S |

---

## Phase 10: growth features (after launch)

| # | Work | Priority | Size |
|---|---|---|---|
| 10.1 | Customer accounts on the existing `Customer` and `Address` schema: OTP or email sign-in, order history, saved bikes and addresses | P3 | L |
| 10.2 | Review submission with moderation, using the existing admin reviews page | P3 | M |
| 10.3 | A "Fits your bike" badge on cards and a "fits my garage" filter | P2 | S–M |
| 10.4 | Instagram feed through the Instagram API with Instagram Login (token stored encrypted and refreshed by cron). Start with the profile link and the hand-picked gallery. | P3 | M |
| 10.5 | Google reviews: keep the manual reviews table (with the reviewer's consent) and link to Google. Use the Places API only if it's worth the cost. | P3 | M |
| 10.6 | WhatsApp Cloud API order messages (templates, opt-in, per-message cost) | P4 | L |
| 10.7 | Coupons, using the existing `Order.discount` field | P4 | M |
| 10.8 | Bundles and cross-sell, product comparison, Build Your Bike | P4 | L–VL |
| 10.9 | Privacy-friendly analytics, only if the owner agrees (needs a CSP update) | P4 | S |
| 10.10 | Products for the 8 empty categories (supplier data) | P3 | VL (data) |

---

## Suggested first approval

If you approve, the work that can start immediately without any production change:
- **Phase 1:** quick bug fixes on one feature branch.
- **Phase 2.1:** the CI workflow.

Both end in a PR for your review. Nothing is deployed until you approve.

At the same time, Phase 0 items 0.1–0.4 are yours to do. I can do 0.2 (the backup encryption) as soon as you say yes.
