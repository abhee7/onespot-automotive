# Admin security audit

Date: 2026-12-22. Branch: `feature/admin-security-hardening`, starting from commit `2966800`.

This audit covers the Onespot Automotive admin panel (`/admin`, `/api/admin`, the admin server actions) and the storefront code that admin features rely on. Four specialist reviewers each read the code independently: application security, database, frontend and infrastructure. Every finding was then checked against the code. Findings marked **[V]** were confirmed by reading the code. **[S]** marks a reasoned estimate of how it could be exploited, not a demonstration.

This report describes the state **before** the hardening work and what has happened to each finding since. It does not claim the application is now free of vulnerabilities. See `ADMIN-PENETRATION-TEST-REPORT.md` for what was tested after the changes, and `PRODUCTION-SECURITY-CHECKLIST.md` for what must still be done before and after a release.

## Starting point

- **Sign-in:** one shared form with a bcrypt password check. A signed JWT cookie (jose HS256) carried the user's id, email, name and role for 7 days. There was no server-side session record, so a cookie stayed valid until it expired even after a logout, a password change or a disabled account.
- **Roles:** three values, `ADMIN`, `STAFF` and `CUSTOMER`. Checks were `requireRole(["ADMIN","STAFF"])`, with some `role === "ADMIN"` comparisons in the services.
- **Missing protections:** there was no two-factor sign-in, password reset, audit log or security headers.
- **Rate limiting:** an in-memory counter in each server instance, so on Vercel every instance had its own count.
- **Good practice already in place:** every admin page, action and route was already behind a sign-in check. Queries went through Prisma with parameters. React escaped output, and no `dangerouslySetInnerHTML` used user data.

## What was not found

- No admin page, server action or route handler could be reached without signing in.
- No SQL injection: all queries use Prisma, and the few raw queries use parameters.
- No stored XSS: React escapes output, and the one HTML-producing component (JSON-LD) escapes `<`.
- No IDOR between customers: the admin has no per-customer ownership, and storefront order pages look orders up by number together with the phone or email.
- No secrets in client bundles: the client chunks were checked for `AUTH_SECRET`, the Cloudinary secret, the database URL and key-like strings.

## Findings and their status

Status: **Fixed** = changed on this branch and covered by tests. **Partly** = reduced, with the rest noted. **Owner** = needs an owner decision or an action outside the code.

### High

| # | Finding | Status |
|---|---|---|
| H1 | Staff could set purchase costs and approve their own prices. `setPriceAction` allowed `priceApproved` and `purchaseCost` for any admin role. [V] | **Fixed.** Only `catalogue.approve` may approve prices or set the purchase cost. A price change by anyone else removes the approval, so the shop hides that price until an approver accepts it, and the editor is told so. The purchase cost is no longer sent to people without approval rights. |
| H2 | Login limiter in memory, per instance, 10 attempts per IP and email. It was easy to spread attempts across instances or IPs, and there was no per-account limit. [V] | **Fixed.** Postgres-backed counters (or Upstash Redis when configured): 40 per IP per 15 min; 5 per email+IP per 10 min and 15 per hour; 20 per account per hour, after which each attempt is slowed progressively, up to 4 s. Failures are written to the audit log, and repeated failures raise an ALERT. |
| H3 | Staff could get around the FuelX and PowerTRONIC "admin only" rules through the generic product screens: toggle active, product edit, variants, image upload and publish. [V] | **Fixed.** A shared `listingRefusal()` check runs in every generic action that can touch an ECU listing. Listing price, approval and publishing need `catalogue.approve`. |
| H4 | Anonymous orders could hold stock indefinitely. With real orders on, anyone could place unpaid orders and drain stock. [S] | **Partly.** At most 3 open unpaid orders per email or phone, 5 orders an hour per phone and per email, plus the IP limit. Stock is still held by unpaid orders until an admin cancels them. An automatic expiry of unpaid orders is an owner decision (see the checklist). |

### Medium

| # | Finding | Status |
|---|---|---|
| M1 | Deleting a product cascaded to its price and stock history. [V] | **Fixed.** The foreign keys are now `RESTRICT`, so a product with history or orders cannot be deleted and the screen offers "Hide it instead". |
| M2 | Order and payment status could jump to any value, and changes left no history. [V] | **Fixed.** Allowed transitions are defined in one place. Each change is conditional on the stored previous value and writes an audit row with the old and new value in the same transaction. Refunds need `payments.refund` plus a fresh identity check, and only from PAID. The order screen shows the history. |
| M3 | A password change did not end other sessions; the old cookie kept working. [V] | **Fixed.** Every session is a database row. A password change or reset, a role change, disabling the account, a two-factor reset and "sign out everywhere" all revoke the sessions. |
| M4 | The dummy hash for unknown emails had a cheaper cost than real hashes, so response time showed which emails exist. [V] | **Fixed.** The dummy hash is a real cost-12 bcrypt hash. Unknown, disabled and wrong-password attempts follow the same path and give the same message. |
| M5 | Brands, motorcycle models and media could be deleted while still in use, leaving broken references. [V] | **Fixed.** Deletes are refused, with counts of what still uses the item. A media delete removes the database row before the file. |
| M6 | Staff could mark a PowerTRONIC fitment "Officially verified". [V] | **Fixed.** This needs `catalogue.approve`, as on FuelX, and so does changing the proof, bike or manufacturer of a verified record. |
| M7 | Checkout overwrote an existing customer's name and phone with whatever was typed. [V] | **Fixed.** Existing customer records are never overwritten. The order keeps what was typed. |
| M8 | The purchase cost was shown to staff. [V] | **Fixed.** The cost and its history are only fetched for `catalogue.approve`. |

### Low

| # | Finding | Status |
|---|---|---|
| L1 | Login `next` filter incomplete: protocol-relative and backslash paths. [V] | **Fixed.** `safeNext()` normalises the address and only allows paths under `/admin`. The sign-in, two-factor and reset pages themselves are excluded. |
| L2 | SSRF guard gaps for remote image downloads: trailing-dot localhost, `[::]`, IPv4-mapped IPv6, DNS rebinding, redirects. [V] | **Fixed.** An exact https host allow-list, a DNS check of every address (private, loopback, link-local, CGNAT, multicast, mapped, 6to4 and Teredo are refused), connections pinned to the checked address, and every redirect hop re-checked (at most 3). |
| L3 | Raw error text returned to admins. [V] | **Fixed.** In the admin actions, errors are logged with a reference and the screen shows a generic message. Import, sync and image-upload reports show only the code of a database error. |
| L4 | No security headers. [V] | **Fixed.** CSP with a per-request nonce and `strict-dynamic`, frame-ancestors none, nosniff, Referrer-Policy, Permissions-Policy, COOP, and HSTS on production builds. `no-store` on admin pages. |
| L5 | CSRF on the upload route relied on SameSite=Lax only. [V] | **Fixed.** The proxy refuses non-GET `/api/admin` requests unless Origin matches Host (or `Sec-Fetch-Site: same-origin`). Server actions already check Origin. |
| L6 | The image optimiser accepted any Cloudinary or Unsplash account. [V] | **Fixed.** Cloudinary is limited to the store's own cloud (`pcacozen`), and its fetch proxy is refused in stored image URLs. |
| L7 | Unbounded input sizes and page numbers. [V] | **Fixed.** Maximums for money, stock, text, URLs, ids, sort order and page numbers. CSV import is limited to 900 KB. |
| L8 | Public limiter in memory; `/api/search` and `validateCart` unlimited. [V] | **Fixed.** Shared limiter; search 120 per minute, cart check 60 per 10 min. |
| L9 | Sample admin passwords published in the login page, README and seed. [V] | **Fixed in the code.** They are removed, and the password policy refuses them by fingerprint. **Owner:** they remain in git history; any environment that ever used them must change them. |
| L10 | `setPriceAction` re-runs the listing publish rules in a second transaction; a failure there leaves the new price without the recheck. [V] | **Open (low).** The new price is unapproved whenever a non-approver changes it, which limits the effect. Merging both steps into one transaction is listed as follow-up. |
| L11 | `AUTH_SECRET` had no minimum length. [V] | **Fixed.** Production refuses to start signing with a missing or short (<32 characters) secret. |

### Database review

| # | Finding | Status |
|---|---|---|
| D1 | The production app most likely connects as the database owner, so a code flaw could alter any table. [S] | **Owner.** `scripts/security/db-roles.sql` proposes a least-privilege `onespot_app` role: log tables SELECT/INSERT only, and only named `User` columns updatable. Applying it needs a Neon role and a variable change, so it was not applied. |
| D2 | Staff could erase price and stock logs through product deletes. [V] | **Fixed** (see M1). The `AuditLog` is append-only through a trigger that refuses UPDATE, DELETE and TRUNCATE, even for the table owner (ENABLE ALWAYS). |
| D3 | Payment status changes were not recorded. [V] | **Fixed** (see M2). |
| D4 | 12 unencrypted database dumps in `backups/`, 4 of them from production, with a loose folder ACL. [V] | **Owner.** `scripts/security/backup-encrypt.ps1` and `restore-test.ps1` were added. The existing dumps were not touched: deleting or encrypting them needs the owner's approval. |
| D5 | `vercel-build` ran migrations on every build, including previews. [V] | **Fixed.** Migrations run only when `VERCEL_ENV=production`. |
| D6 | Checkout overwrote customers. [V] | **Fixed** (see M7). |
| D7 | `db:reset` had no guard against a remote database. [V] | **Fixed.** It refuses unless both database URLs are local. |
| D8 | No data-retention policy for logs and personal data. | **Owner.** Listed in the checklist. Nothing is deleted automatically. |

### Infrastructure and frontend review (additional)

- **Demo credentials box on the login page:** removed.
- **Staff could not change their own password:** every admin now has a Security page with password, two-factor, recovery codes, sessions and sign-in history.
- **Missing confirmation dialogs:** added for payment status, refunds (type the order number), real orders and shipping charges, price approval, listing publish and unpublish, variant removal, CSV import without a check, and all user-management actions.
- **Upload route:** now checks magic bytes, file name, size (4 MB), pixel count and form fields, scans for embedded markup, strips JPEG metadata (EXIF/GPS) and audits every upload.
- **`npm audit`:** before, 5 vulnerabilities (1 critical). Now 4 high, all inside the Prisma CLI (`effect`, `mysql2`), used only at build and migrate time. The only fix offered downgrades Prisma to 6.x, so they were left; see the checklist.
- **Database TLS:** a remote database URL with `sslmode=disable` or `no-verify` is refused; a missing sslmode logs a warning.

## Not in scope or not present

- **Razorpay / online payments:** not implemented in this project. Payment status is recorded by hand. The spec's Razorpay protections (signature verification, webhooks, amount checks) are listed in the checklist for when online payment is added.
- **Customer accounts:** the storefront has no customer sign-in, so customer-side authentication was not reviewed.
- **Vercel, Neon and Cloudinary account settings:** access, 2FA on those accounts and team members could not be inspected from the code; they are listed in the checklist.
