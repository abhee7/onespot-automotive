# Admin security implementation

Date: 2026-12-22. Branch: `feature/admin-security-hardening`. Nothing on this branch has been deployed.

This document explains what was built, where it lives, and how to run it. The findings it answers are in `ADMIN-SECURITY-AUDIT.md`. What was attacked afterwards is in `ADMIN-PENETRATION-TEST-REPORT.md`, and the release steps are in `PRODUCTION-SECURITY-CHECKLIST.md`.

The existing sign-in was extended rather than replaced: the same jose-signed cookie, bcrypt hashes and `User` table. No second authentication system was added.

## 1. Sign-in, sessions and two-factor

### Passwords
- **Hashing:** bcrypt, cost 12 (`src/lib/auth/passwords.ts`). Existing hashes keep working. Unknown emails are checked against a real cost-12 dummy hash, so timing does not show which accounts exist.
- **Policy** (`src/lib/auth/password-policy.ts`): at least 12 characters and at most 72 bytes, at least 6 different characters, and no common words, name or email. The retired sample passwords are refused through a stored fingerprint, not the text itself.
- **Reset:** `/admin/forgot` always gives the same answer. When email is configured, the link `/admin/reset#token` is valid for 30 minutes and works once. The token sits after `#`, so it never reaches server logs or a Referer header. Only its sha256 is stored. Using it ends every session of that account.
- **Without email:** a Super Admin creates the link under Settings › Security › Administrators, or with the command-line tool. A Super Admin's link for an existing account lasts 2 hours, the set-up link for a new account 24 hours, and a command-line link 30 minutes.

### Sessions (`src/lib/auth/session.ts`, `src/lib/auth/token.ts`)
- **Cookie:** `__Host-onespot_session` in production (`onespot_session` in development). It is HttpOnly, SameSite=Lax and Secure in production, has the path `/`, and holds only a signed `{sub, sid}` with audience `onespot-admin`.
- **Server side:** each session is an `AdminSession` row. It lasts at most 8 hours and ends after 45 minutes without activity. It also records whether the second factor was passed and the time of the last identity check.
- **Rotation:** signing in always creates a new session and revokes the one the browser had.
- **Revocation:** logout, "sign out other devices", password change or reset, role change, disabling the account, a two-factor reset and "sign out everywhere" (Super Admin) all end sessions immediately. The next request is refused.
- **`AUTH_SECRET`:** production refuses a missing or short secret (under 32 characters).

### Two-factor sign-in (`src/lib/auth/totp.ts`, `src/lib/auth/crypto.ts`, `src/services/admin/security.ts`)
- **Codes:** authenticator-app codes (RFC 6238: SHA-1, 6 digits, 30 seconds, one step of drift). A code is accepted only once, because the last used step is stored.
- **Secret storage:** the secret is encrypted with AES-256-GCM and bound to the user id. Its key is derived with HKDF from `MFA_ENCRYPTION_KEY`, or from `AUTH_SECRET` when that is not set.
- **Recovery codes:** 10 codes of 10 characters, stored as HMAC hashes. Each works once, and using one raises an ALERT.
- **Who must use it:** nobody since 2026-12-26, by the owner's decision: it is optional for every role, and a password alone opens an account without it. Whoever switches it on is always asked for the code. One setting, `REQUIRE_MFA` in `src/lib/auth/mfa-policy.ts`, makes it required again for any role that can see customers, orders, money or payments, or manage users (Super Admin, Admin, Staff, Order Manager and Support). Those people are then sent to `/admin/mfa-setup` at their next sign-in and cannot reach anything else until it is done.
- **Code attempts:** 6 per 15 minutes per account.
- **Sign-in stages:** password, then `/admin/verify` (or `/admin/mfa-setup`), then the admin. A session that has only passed the password can reach nothing but those two pages and sign-out.

### Re-authentication for risky actions
These actions need the password or an authenticator code entered within the last 10 minutes:
- refunds
- payment settings and shipping charges
- bulk prices and bulk approval
- approving source prices
- imports that write
- bulk publishing
- the FuelX bulk price, approve and publish actions
- every user-management action

When the check is missing, the server returns `{ reauth: true }`. The shared `ReauthProvider` (`src/components/admin/reauth.tsx`) then asks once and repeats the action.

## 2. Roles and permissions

- **One role per account:** `SUPER_ADMIN`, `ADMIN`, `INVENTORY_MANAGER`, `ORDER_MANAGER`, `CONTENT_MANAGER`, `SUPPORT`. The existing `STAFF` keeps its previous rights, except approvals and deletes.
- **Permission map:** a fixed map in `src/lib/auth/permissions.ts`, with 33 permissions. Anything not listed is denied. The Roles screen shows the matrix.
- **Pages:** each page starts with `requirePermission(...)` before reading any data.
- **Actions and routes:** every server action calls `requirePermission`, and every route handler calls `getUserForApi`. A refusal is written to the audit log as `ACCESS_DENIED` (WARNING).
- **Hidden controls:** the screens hide or disable controls a role may not use, but the server enforces every rule on its own.
- **Field-level rule** (`src/services/admin/product-fields.ts`): a content manager may edit descriptions and images but nothing else. If any other field changes, the whole save is refused with the list of fields.
- **Account safeguards:** the last active Super Admin cannot be demoted or disabled; this is protected against two requests at once with a row lock. Nobody can change their own role, status or two-factor through the user-management screen.

## 3. Audit log (`src/lib/audit.ts`)

- **What a row holds:** `AuditLog` is append-only. Each row records actor id, email and role, action, target type and id, result, severity, a summary, safe metadata, IP, user agent, request id and time.
- **Protection:** a database trigger refuses UPDATE, DELETE and TRUNCATE, even for the table owner. The table has no foreign keys, so deleting other records never touches the log.
- **Atomicity:** sensitive writes record their audit row in the same transaction. If the row cannot be written, the change is not made.
- **Safe metadata:** `safeData()` removes keys that look like passwords, tokens, secrets, codes or personal details before they are stored.
- **Coverage:** sign-in, failed sign-in, limits, two-factor, sessions, passwords, user management, access denials, prices and approvals, stock, orders and payments, settings, products, catalogue imports and exports, media, customers, enquiries and reviews.
- **Alerts:** WARNING and ALERT rows are also written to the server log as structured lines. ALERT rows are emailed to `SECURITY_ALERT_EMAIL` when Resend is configured.
- **Viewing:** Settings › Security › Audit log (`security.audit`), with filters.

## 4. Rate limits (`src/lib/rate-limit.ts`)

- **Storage:** Upstash Redis REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, otherwise an atomic Postgres upsert in `RateLimit`. Both work across Vercel instances, and there is no in-memory fallback. Keys are sha256 hashes, so no email or IP is stored in clear.
- **Limits:**
  - **Sign-in:** 40 per IP per 15 min; 5 per email+IP per 10 min and 15 per hour; 20 per account per hour, then slowed down (up to 4 s per attempt), and refused after 60 in the hour. The high hard cap means blocking the owner on purpose takes a sustained attack from many addresses, and it lifts after the hour.
  - **Two-factor codes:** 6 per 15 min per account.
  - **Admin work, per person:** imports 10, bulk actions 30, exports 20 per 10 min. An unusual number of exports raises a WARNING.
  - **Uploads:** 60 per 10 min per person.
  - **Storefront:** orders 5 per hour per phone and per email, with at most 3 open unpaid orders per contact; search 120 per minute; cart check 60 per 10 min; the existing enquiry limits.
- **Client IP:** taken from Vercel's headers on Vercel, from forwarded headers only when `TRUST_PROXY=true`, and otherwise treated as "local".

## 5. Request protection

- **Proxy (`src/proxy.ts`):**
  - A CSP with a fresh nonce for every page, using `strict-dynamic` for scripts. Styles allow `'unsafe-inline'` because of toasts, dialogs and charts.
  - A request id on every request (`x-request-id`), replacing any value the client sent.
  - `no-store` on admin pages.
  - Non-GET calls to `/api/admin` are refused unless they come from the site itself.
  - An optimistic admin gate that also catches encoded paths such as `/%61dmin`.
- **Response headers (`next.config.ts`):** nosniff, frame-ancestors none / X-Frame-Options DENY, Referrer-Policy, Permissions-Policy and COOP. HSTS is sent by production builds only. `/admin/reset` sends no referrer, and `/uploads/*` is sandboxed.
- **Images:** the image optimiser only accepts the store's Cloudinary cloud and the local `/images` and `/uploads` folders. Stored image URLs refuse other clouds, Cloudinary's fetch proxy and fetch transformations (`l_fetch:`, `u_fetch:`), and local paths with encoded characters.
- **Server actions:** Next checks Origin against Host. The proxy also refuses any server-action POST whose Origin is missing or foreign, because Next skips its own check when the header is absent. Every action validates its input with Zod schemas that have maximums. Unknown fields are dropped, so `role`, `isActive`, `priceApproved` and similar fields cannot be slipped in.
- **Redirects:** `safeNext()` only allows paths under `/admin`.
- **Errors:** screens show a generic message with a reference; the details go to the server log only.

## 6. Uploads and remote images

- **Upload route** (`src/app/api/admin/upload/route.ts`, `src/services/admin/storage.ts`):
  - permission `media.upload` and a per-person limit
  - one file, up to 4 MB, and at most 5 form fields
  - the type is checked by magic bytes (JPEG, PNG, WebP, AVIF only)
  - a safe file name whose extension matches the type
  - a size check from the image header (at most 40 megapixels)
  - a scan for embedded script, PHP, HTML, SVG, iframe, object, embed and `javascript:`
  - EXIF, XMP and GPS data stripped from JPEGs
  - every attempt audited
- **Remote images:** downloads use https only, from an exact host allow-list. Every resolved address is checked, the connection is pinned to it, and each redirect is checked again (at most 3).

## 7. Database changes (additive only)

- `20261216120000_admin_roles`: adds the five new role values.
- `20261216120100_admin_security`:
  - New `User` columns for the password date and two-factor.
  - New tables `AdminSession`, `MfaRecoveryCode`, `PasswordResetToken`, `AuditLog` and `RateLimit`.
  - The append-only trigger.
  - `PriceChangeLog.product` and `InventoryLog.product` changed from CASCADE to RESTRICT.
- No data is deleted or rewritten, and existing accounts keep their role and password.
- Both migrations were applied to two throwaway copies of the local database, with no schema drift. **They have not been applied to the real local database or to production.**

## 8. Screens

- **Sign-in pages:** `/admin/login` (demo credentials removed), `/admin/verify`, `/admin/mfa-setup`, `/admin/forgot` and `/admin/reset`.
- **Settings › Security** (every admin): password, two-factor, recovery codes, active sessions (device, place, last activity, expiry, revoke), sign-in history and failed attempts.
- **Settings › Security › Administrators** (`security.users`): add an admin (gives a one-time set-up link), change role, disable or enable, reset two-factor, sign out everywhere, create a reset link. Every action asks for confirmation, and changes involving a Super Admin need the email typed.
- **Settings › Security › Roles:** the permission matrix.
- **Settings › Security › Audit log:** the filterable log.
- **Dashboard and navigation:** only show what the role may see; refused data is not fetched.
- **Auto-refresh:** stops after 15 minutes without input.

## 9. Tools and scripts

- `npm run admin:account -- <list|make-super|reset-link|reset-mfa>`:
  - The default is a dry run. `--apply` writes, and `--allow-remote` is also needed for a non-local database.
  - Every write is audited with the actor `CLI`.
- `scripts/security/backup-encrypt.ps1`: a dump, a row-count manifest, gpg AES-256 encryption and a decrypt check.
- `scripts/security/restore-test.ps1`: restores into a throwaway local database and compares counts.
- `scripts/security/db-roles.sql`: the proposed least-privilege database role (not applied).
- `db:reset` refuses a non-local database. `vercel-build` runs migrations only for production.

## 10. Configuration

New variables are documented in `.env.example` and `docs/ENVIRONMENT_SETUP.md`.

| Variable | Needed | Purpose |
|---|---|---|
| `AUTH_SECRET` | yes (32+ chars) | signs session cookies; fallback key for two-factor secrets |
| `MFA_ENCRYPTION_KEY` | strongly recommended (32+ chars) | encrypts two-factor secrets; keep it stable, or existing enrolments stop working |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | reset emails and security alerts |
| `SECURITY_ALERT_EMAIL` | optional | receives ALERT events |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | optional | Redis rate limiting; Postgres is used without them |
| `TRUST_PROXY` | only off Vercel | trust X-Forwarded-For behind your own proxy |

## 11. Tests

`npx vitest run`: 30 files, 1,650 tests pass and 1 is an expected failure that documents an open bug. `npx tsc --noEmit` and `npx eslint src tests scripts` are clean, and `next build` succeeds.

- `tests/regression-admin-guards.test.ts`: every admin action signed out, half signed in, and as each of the 7 roles, against a table of expected permissions.
- `tests/admin-permissions.test.ts`, `tests/admin-ui-access.test.ts`: the permission matrix, order and payment rules, the field rule, price approval, delete refusals, and page guards.
- `tests/auth-core.test.ts`: RFC 6238 vectors, replay, encryption binding, recovery codes, password policy, safeNext, tokens, the limiter and audit redaction.
- `tests/proxy-headers.test.ts`, `tests/upload-security.test.ts`, `tests/security.test.ts`: CSP, the gate, the origin check, uploads, the SSRF allow-list, DNS pinning and redirects.
- `tests/security-integration.test.ts`: against a real local database copy (`SECURITY_TEST_DATABASE_URL`). It covers parallel limit counting, single-use TOTP, recovery codes and reset links, the last-Super-Admin race, session revocation and the append-only audit log.

## 12. Known limits

- **Unpaid real orders** still hold stock until an admin cancels them.
- **Two-factor on a new phone:** roles that require two-factor cannot switch it off themselves. A Super Admin resets it, or the command-line tool does.
- **CSP and styles:** the CSP allows inline styles. `/_global-error` is prerendered without a nonce, so its scripts are blocked, but the plain error text still shows. Zod may log one harmless CSP notice about `eval`.
- **PNG, WebP and AVIF uploads** keep their metadata. Only JPEG metadata is stripped.
- **`npm audit`:** 4 high advisories remain inside the Prisma CLI (build and migrate time only).
- **Listing publish rules:** `setPriceAction` re-checks them in a second transaction (L10).
- **Audit log and the table owner:** the trigger stops changes through normal statements, but the database role that owns the table can switch the trigger off. Production should run the app as a non-owner role (`scripts/security/db-roles.sql`, pentest F4).
- **Second-factor limit:** someone who knows an admin's password can use up that admin's 6 code attempts per 15 minutes and delay their sign-in (pentest F14). The password alone still gets them nothing.
- **First sign-in of an account without two-factor:** whoever has the password can set up their own authenticator. Make sure existing accounts have new passwords and set up two-factor straight after the release (pentest F12).
