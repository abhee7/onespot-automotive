# Onespot Automotive: production readiness checklist

**Date:** 23 December 2026
**Status as of:** the master audit ([MASTER-PROJECT-AUDIT.md](MASTER-PROJECT-AUDIT.md)). Work items are in [REMAINING-IMPLEMENTATION-ROADMAP.md](REMAINING-IMPLEMENTATION-ROADMAP.md).
**Security setup and the security incident steps:** these stay in [PRODUCTION-SECURITY-CHECKLIST.md](PRODUCTION-SECURITY-CHECKLIST.md). This list doesn't repeat them; it refers to them.

**Key:**
- ✅ done and verified
- ❌ not done
- ⏳ partly done
- 👤 owner action
- 🔧 code work (roadmap item in brackets)

Each section is a gate. Don't take the step in its heading until every line in that section, and in the sections before it, is ✅.

---

## Where things stand

| Gate | Step | Status |
|---|---|---|
| §1 | Operate the live site safely (today, demo mode) | ❌ 2 owner items open |
| §2 | Every deploy | ⏳ process exists; no CI yet |
| §3 | Take real orders (demo off, payment arranged on confirmation) | ❌ not ready |
| §4 | Take online payments (Razorpay live) | ❌ not ready |
| §5 | Let search engines index the site | ❌ not ready |
| §6 | Automated dispatch (Shiprocket) | ❌ not started |
| §7 | Ongoing operations | ⏳ |

---

## §1 Operate safely today (demo mode)

- [ ] 👤 **Super Admin has two-factor set up.** Password changed from the generated one, and recovery codes stored offline. [0.1] (SEC-1)
- [ ] 👤 **Staff account** has two-factor set up, or is disabled. [0.1]
- [ ] 👤 **`.env.vercel-admin`:** moved to a password manager and deleted after the sign-in above. [0.1] (SEC-4)
- [ ] 👤🔧 **Production dumps in `backups/`:** encrypted with gpg, restore tested, plaintext deleted. 5 production dumps, latest `production-neon-20261222-142155-before-security.dump`. [0.2] (SEC-2)
- [x] ✅ `MFA_ENCRYPTION_KEY` set in Vercel Production (22 Dec).
- [x] ✅ Security headers and CSP live (verified on the live site 23 Dec).
- [x] ✅ Admin pages and APIs require sign-in and permission (45 pages and 3 APIs checked).
- [x] ✅ No secrets in git (full history checked).
- [x] ✅ noindex on every page (intended until §5).
- [x] ✅ Checkout in demo mode, so no real orders can be placed by mistake.
- [ ] 👤 Collaborators: decide between a fork-and-PR workflow and GitHub Pro branch protection. `main` is unprotected and has 2 write collaborators. [0.10] (SEC-5)

## §2 Every deploy (repeat each time)

- [ ] **Owner approval for this deploy** is written in chat.
- [ ] **On `main` at a reviewed commit:** `git log origin/main` checked for unexpected commits (the collaborators can push). (SEC-5)
- [ ] **Clean tree:** `git status` shows no stray changes. Deploy from a clean, tagged commit. [8.3]
- [ ] **Checks pass:** typecheck, lint, Vitest and `next build` all pass. This would be automatic once CI exists. [2.1]
- [ ] **Migrations are additive** (expand, then contract), with no destructive SQL. (QA-14)
- [ ] **Backup taken first if the deploy has migrations or data changes,** encrypted (`scripts/security/backup-encrypt.ps1`).
- [ ] **After the deploy:**
  - smoke test `/`, `/shop`, a product page, `/checkout`, `/admin/login` (200), `/admin` (redirects) and the admin export without a session (401)
  - check the Vercel logs for errors
- [ ] **Memory and docs updated** with what was released.

## §3 Before taking real orders (turning demo mode off)

**Business and content (👤):**
- [ ] **Stock policy decided and applied.** Today 212 of 215 live products are out of stock. Either enter real stock or mark items as supplied to order. [0.3, 3.9] (UX-1)
- [ ] **WhatsApp number (with 91), phone, email, address and hours** entered in Admin → Settings. No "To be confirmed" left on the live site. [0.4] (INT-1, UX-10)
- [ ] **Policy texts supplied** (returns, cancellation, refund, shipping and delivery, warranty and fitment), with a privacy notice and grievance contact reviewed by a lawyer. [0.6]
- [ ] **Custom domain connected** and `NEXT_PUBLIC_SITE_URL` set to it. [0.5]
- [ ] **Sample and placeholder copy removed:** the helmets "sample brand range" text, the map placeholder, the About page's stock photography (or labelled), and the 151 performance claims reworded. [4.3] (UX-10, CAT-4)

**Code (🔧):**
- [ ] **Quick bug fixes merged,** especially:
  - shipped-order cancel blocked (SHP-1)
  - WhatsApp fallback and country code (INT-2, INT-3)
  - brand pagination (UX-2)
  - stable sort (UX-3)
  - stock filter (UX-4)
  - search error handling (QA-3)
  - error page copy (QA-9)

  [Phase 1]
- [ ] **CI running** on `main` and PRs. [2.1]
- [ ] **Error monitoring (Sentry) and an uptime check** live. The code is ready; the settings in Vercel are missing: `SENTRY-SETUP.md`. [2.3]
- [ ] **Policy pages live,** linked in the footer and at checkout, with a consent checkbox. [3.1]
- [ ] **Unpaid orders expire automatically and release their stock;** per-order quantity cap. [3.2]
- [ ] **Idempotency key and "price changed" check** at checkout. [3.3]
- [ ] **Email working:**
  - Resend set up with a verified domain (SPF and DKIM)
  - `RESEND_API_KEY`, `EMAIL_FROM` and `SECURITY_ALERT_EMAIL` set in Vercel Production
  - owner alerts for new orders and enquiries, and customer order emails, tested

  [3.4]
- [ ] **Payment ledger** (amount, method, reference) and a refund-owed warning. [3.5]
- [ ] **Shipment fields** (courier, AWB, tracking URL) on orders. [3.6]
- [ ] **Confirmed motorcycle saved on each ECU or FuelX order line.** [3.7]
- [ ] **Honeypot on the general enquiry form.** [1.11]

**Verification:**
- [ ] **Full test order on a preview deploy:**
  - place the order
  - owner email received
  - customer email received
  - mark paid
  - add shipping details
  - "shipped" email sent
  - delivered
- [ ] **Cancel path tested:** stock is restored, and a refund is flagged when the order was paid.
- [ ] **Owner approval to turn off demo mode** (an admin setting that requires re-authentication).

## §4 Before taking online payments (Razorpay live)

- [ ] **Everything in §3.**
- [ ] 👤 **GSTIN, HSN codes and rates confirmed by the CA,** including whether prices include GST. [0.7]
- [ ] 👤 **Razorpay KYC approved.** Test and live key pairs, and a webhook secret. [0.9]
- [ ] 🔧 **GST model live:**
  - a tax snapshot on each order line
  - CGST and SGST, or IGST
  - a sequential invoice number per financial year (16 characters or fewer)
  - a printable invoice
  - all 875 products given an HSN code and rate

  [6.1] (ECO-3)
- [ ] 🔧 **Razorpay built as specified:**
  - order created on the server
  - Checkout.js opened with the server's `order_id` only
  - HMAC signature verified on the server
  - webhook signature verified and events handled idempotently
  - `Payment` and `Refund` tables

  [6.2] (ECO-1)
- [ ] 🔧 **CSP and Permissions-Policy** allow the Razorpay domains only. [6.3]
- [ ] 🔧 **Refunds through the Razorpay API from admin,** with re-authentication. [6.4]
- [ ] **End-to-end test in Razorpay test mode:**
  - a successful payment
  - a failed payment
  - an abandoned checkout, where the order expires and stock is released
  - a webhook replayed twice, which must cause no double effect
  - a full refund
  - a partial refund, if supported
- [ ] 🔧 **Daily reconciliation job** in place, or a manual reconciliation routine agreed. [6.5]
- [ ] 👤 **Live keys added to Vercel Production** as sensitive variables, with owner approval.
- [ ] **First live payment of a small amount,** refunded and checked against the Razorpay dashboard.

## §5 Before letting search engines index the site

- [ ] **Custom domain live,** and `NEXT_PUBLIC_SITE_URL` matches it.
- [ ] 🔧 **noindex controlled by an environment variable,** and previews always noindex. [5.1] (UX-7)
- [ ] 🔧 **Canonical URLs on all catalogue pages,** with filtered and sorted pages set to noindex,follow, and empty brand pages set to noindex. [5.2] (UX-6)
- [ ] 🔧 **Open Graph and Twitter tags per page,** plus BreadcrumbList and Organization/AutoPartsStore structured data with the real address. [5.3]
- [ ] 🔧 **Sitemap covers brands and bike pages** and leaves out empty categories. [5.4]
- [ ] **Real content in place** (§3 content items), with stock and availability correct in the Product structured data.
- [ ] 👤 **Google Search Console** domain verified and sitemap submitted. [5.5]
- [ ] 👤 **Google Business Profile claimed,** with the name, address and phone matching the site. [0.10]
- [ ] **Owner approval to switch indexing on.**

## §6 Before automated dispatch (Shiprocket)

- [ ] 👤 **Shiprocket account:**
  - KYC done
  - pickup location registered
  - API user created
  - wallet or COD remittance set up
  - webhook token set
- [ ] 🔧 **Weight, dimensions and HSN** filled in on every sellable product. [7.1]
- [ ] 🔧 **Serviceability and rates** at checkout, with an honest delivery estimate. [7.2]
- [ ] 🔧 **Order creation, AWB and pickup;** labels from admin; tracking webhook (with token check); RTO and NDR handling. [7.3]
- [ ] **End-to-end test shipment,** then cancel it, using Shiprocket's test or a real low-value parcel.
- [ ] **Owner approval.**

## §7 Ongoing operations

- [ ] **Weekly encrypted backup,** with a restore tested monthly (`scripts/security/restore-test.ps1`).
- [ ] **Least-privilege database role** for the live site. [8.1] (SEC-3, F4)
- [ ] **Upstash rate limiting configured.** [8.2]
- [ ] **Monthly review of `npm audit`;** Prisma patch tracked. [8.6]
- [ ] **Monthly review of the audit log** (Admin → Settings → Security → Audit).
- [ ] **Quarterly review of admin users and roles;** disable unused accounts.
- [ ] **Retention clean-up** for sessions, tokens and rate-limit rows. [8.5]
- [ ] **Red Rooster prices re-synced and staged changes reviewed** at least monthly. Prices and fitment are never auto-published.
- [ ] **Vercel image-optimisation and Cloudinary usage** checked monthly. [9.4]
