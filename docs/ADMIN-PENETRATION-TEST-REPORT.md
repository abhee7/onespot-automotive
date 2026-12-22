# Admin penetration test report

Date: 2026-12-22. Branch: `feature/admin-security-hardening` (uncommitted at test time).

## Scope and method

- **Target:** a production build (`next build` + `next start`) at `http://localhost:3100`, on this computer only.
- **Data:** a throwaway Postgres copy of the local database, `onespot_pentest`, with both new migrations applied. The real local database, the owner's running store (port 3000), the live site, Neon, Vercel, Cloudinary and every other outside service were **not** touched.
- **Accounts:** one throwaway test account per role (Super Admin, Admin, Staff, Inventory, Order, Content, Support). Their passwords were generated at random and kept only in a temporary file outside the project.
- **Who tested:** a separate tester agent ran real requests: HTTP calls, server-action calls with the `Next-Action` header, direct database checks, and timing measurements. The lead then retested the fixes and walked through the main screens in a browser.
- **Email:** email sending is not configured on this computer, so no alert or reset emails were sent.
- **Limits:** the tester could not sign tokens with the real `AUTH_SECRET` (it was deliberately not read). Live image downloads from suppliers and real uploads to Cloudinary were not run. These are marked NOT TESTED below.

No test can prove the absence of vulnerabilities. This report records what was tried and what was found.

## Summary

| Severity | Found | Fixed after the test | Left for the owner or accepted |
|---|---|---|---|
| Critical | 0 | – | – |
| High | 0 | – | – |
| Medium | 1 (F4) | – | 1: needs a database role change in production |
| Low | 5 (F1, F2, F3, F5, F7) | 5 | – |
| Info | 9 (F6, F8–F14) | 5 (F6, F8, F9, F11, F13) | 4 (F10, F12, F14, and the F4 alert sink) |

## Results by test

| # | Test | Result | Notes |
|---|---|---|---|
| 1 | Unauthenticated access | **PASS** | All 41 admin pages redirect to sign-in, and API routes return 401, including encoded paths (`/%61dmin`, `/admin.rsc`, `/admin;x`, `//admin`, `/x/../admin`, `%2f`, case variants) and prefetch/RSC/`x-middleware-subrequest` headers. Forged tokens (garbage, `alg:none`, empty or common secrets) are refused. All 93 admin server actions refuse without a session. Not tested: an expired or wrong-audience token with a valid signature (needs the secret); session expiry on the server side was tested in 4. |
| 2 | Brute force and enumeration | **PASS** (F3 fixed) | Unknown email, wrong password, disabled account and customer account all give the same message and no cookie. Timing: 211 ms vs 214 ms median. The per email+IP lock held, including against spoofed forwarding headers, email case or space tricks, and a parallel burst (exactly 5 checks out of 12). The per-IP lock held from attempt 41. Forgot-password always answers the same and is limited. |
| 3 | Two-factor bypass | **PASS** | A password-only session can reach nothing but the two-factor pages. Replayed, previous-step and reused codes are refused; two parallel copies of one code: only one succeeds. A recovery code works once. The code limit holds and survives a new password sign-in. Alerts were written. |
| 4 | Sessions | **PASS** | New session at sign-in (fixation prevented); logout revokes on the server; "sign out other devices"; password change and reset revoke; a disabled account loses access on the next request; idle timeout at 45 min; hard expiry; a session moved to another user is refused. Cookie: `__Host-`, Secure, HttpOnly, SameSite=Lax, Path=/. |
| 5 | Privilege escalation | **PASS** (F1, F2 fixed) | 27 pages × 7 roles: every forbidden page is refused with no data. Every lower role was refused when trying to make itself Super Admin, change roles, disable the Super Admin, reset two-factor, create reset links, change payment settings, approve prices, refund, delete, approve listings and import. A Super Admin cannot edit their own account. Two Super Admins demoting each other at once: one wins, so one always remains. |
| 6 | IDOR | **PASS** | Revoking another user's session id, using another product's variant or image id, and reading the audit log without permission were all refused. |
| 7 | Mass assignment | **PASS** | Extra fields (`isActive`, `mfaSecret`, `role`, `priceApproved`, `purchaseCost`, `verified`, `passwordHash`, ids) are stripped or refused. The content-manager field rule held. |
| 8 | CSRF / origin | **PASS** (F6 fixed) | Foreign, `null` and look-alike origins are refused on server actions and `/api/admin`. Since the fix, a missing Origin is refused too. |
| 9 | XSS | **PASS** | Payloads stored in 12 kinds of field render as text on 14 storefront and admin pages, including the audit log. JSON-LD escapes `<`. Reflected parameters are clean. The CSP has no `unsafe-inline` for scripts, and every script tag carries the nonce. |
| 10 | SQL injection | **PASS** (F5 fixed) | 10 payloads × 24 parameters: no slow responses and no database errors. Every raw query is parameterised. CSV exports neutralise formulas. |
| 11 | SSRF | **PASS** (F7 fixed) | The allow-list and DNS check refuse internal, encoded, IPv6-mapped and look-alike addresses, credentials and other ports. `/_next/image` refuses internal hosts. Not tested live: the supplier download paths (they would contact outside sites). |
| 12 | Open redirect | **PASS** | 23 `next=` variants all stay inside `/admin`. Reset tokens travel after `#`, with no referrer sent. |
| 13 | File upload | **PASS** (refused cases only) | 24 bad files (wrong magic bytes, SVG/HTML, script/PHP polyglots, double extensions, path traversal, NUL, oversize, huge dimensions, extra fields) were refused with the right status, and every attempt was audited. No file was stored. |
| 14 | Reset and invite tokens | **PASS** (F13 fixed) | Only the hash is stored. Old, reused, expired, disabled-user and customer tokens are refused. The password policy is enforced. |
| 15 | Disclosure and hardening | **PARTIAL** (F4) | Security headers on every page, `no-store` on admin, no `x-powered-by`, no source maps, no stack traces. Audit-log UPDATE/DELETE/TRUNCATE are blocked, but the table owner can switch the trigger off (F4). |

## Findings

### F4: Medium. The audit log can be altered by the database role that owns it (open, owner action)
- **Cause:** append-only is enforced by triggers (`prisma/migrations/20261216120100_admin_security/migration.sql`). A role that owns the table can run `ALTER TABLE … DISABLE TRIGGER` and then change rows; the tester showed this inside a rolled-back transaction. Locally the app connects as `postgres`. In production it most likely connects as the Neon owner role.
- **Fix:** run the application as a non-owner role with only SELECT and INSERT on `AuditLog` (`scripts/security/db-roles.sql`), and keep the owner role for migrations only. Optionally, also copy ALERT rows to an outside log. **Status:** needs the owner's approval and a Neon role change; see the checklist (D2).

### F1: Low. Staff could mark fitments verified (fixed)
`setFitmentVerifiedAction` asked for `catalogue.edit`, while the permission list says verifying is an approval. **Fix:** it now requires `catalogue.approve`, the product screen shows the switch only to approvers, and the guard test table was updated.

### F2: Low. A GST change by a non-approver kept the price approval (fixed)
**Fix:** `src/services/admin/pricing.ts` treats a GST change as a price change, so for non-approvers it withdraws the approval, as any other price change does.

### F3: Low. The per-account sign-in limit only slowed attempts (fixed)
**Fix:** after 20 attempts an hour, attempts are slowed down; after 60 they are refused for the rest of the hour, before the password is checked, and an ALERT is written. The cap is high so that locking the owner out on purpose takes a sustained attack, and the lock lifts by itself. Covered by `tests/login-account-cap.test.ts`.

### F5: Low. A NUL byte crashed the PowerTRONIC export (fixed)
**Fix:** the filter parser drops control characters, and the export route catches errors and returns a message with a reference. The error is logged.

### F7: Low. Two gaps in the stored image URL check (fixed)
Cloudinary fetch transformations under the store's own cloud (`l_fetch:`, `u_fetch:`) and local paths with encoded characters (`/uploads/%2e%2e/admin/settings`) were accepted. **Fix:** local paths may contain only plain characters, and Cloudinary paths may not contain `%` or `fetch:`. All stored images in the local database were checked against the new rule, and none is affected. Tests added. **Also recommended in the Cloudinary account:** turn on strict transformations and block "Fetched URL" delivery.

### Informational
- **F6 (fixed):** Next's own origin check skips requests without an Origin header. The proxy now refuses any server-action POST whose Origin is missing or foreign. Retested: missing Origin → 403; foreign → 403; own → allowed.
- **F8 (fixed):** the embedded-code scan in uploads now also looks for `<svg`, `<iframe`, `<object`, `<embed`, `<body` and `javascript:`.
- **F9 (fixed):** the image optimiser now serves only `/images/**` and `/uploads/**` locally. Retested: `/_next/image?url=/admin/settings` → 400; the store's own images → 200.
- **F10 (accepted):** a refused page answers HTTP 200 with a streamed redirect (because of the loading boundary) instead of 307. No data leaks; monitoring should not rely on the status code.
- **F11 (fixed):** a password-only sign-in is now logged as "Password accepted; two-factor set-up is still required", and a successful identity check is logged.
- **F12 (owner):** whoever has the password of an account that never set up two-factor can set up their own authenticator at first sign-in. After the release, change every existing admin password and have each admin set up two-factor straight away (checklist C1, C3).
- **F13 (fixed):** a Super Admin's reset link for an existing account now lasts 2 hours (the set-up link for a new account still lasts 24 hours).
- **F14 (accepted):** someone who knows an admin's password can use up that admin's 6 code attempts per 15 minutes and delay their sign-in. The password alone still grants nothing; the limit protects the code from guessing.

## Retest after the fixes

- `npx tsc --noEmit`, `npx eslint src tests scripts next.config.ts`: clean.
- `npx vitest run`: 30 files, 1,650 tests pass, plus 1 expected failure. The 6 database integration tests ran against the test copy.
- `next build`: succeeds. The rebuilt server was retested live for F6 and F9; F1, F2, F3, F5 and F7 are covered by unit tests.
- **Browser walk-through as the Super Admin on the rebuilt server:**
  - sign-in, required two-factor set-up, recovery codes, dashboard
  - all 20 main admin pages load with no console errors
  - a stock adjustment
  - a shipping-fee change with its confirmation and the identity check: the check appears once the last one is older than 10 minutes, the code is accepted, and the change saves
  - a storefront order through checkout, then an order status change in the admin with its History entry
  - the Security page

## Data left in the test copy

The copy `onespot_pentest` contains test payloads (renamed products, script text in fields, extra test users, a test order, changed settings). It is local and disposable: drop it with `dropdb onespot_pentest` when no longer needed.
