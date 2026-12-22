# Production security checklist

Use this list before and after releasing the admin security work (`feature/admin-security-hardening`). Each item says who does it. Nothing here has been done in production yet. The release itself needs the owner's explicit approval.

Following the list reduces risk, but it does not guarantee there are no vulnerabilities.

## A. Before the release

| # | Item | Who | How |
|---|---|---|---|
| A1 | Take a fresh production backup and test the restore | Owner, or Claude with approval | `scripts/security/backup-encrypt.ps1` (needs gpg and the PostgreSQL client tools), then `scripts/security/restore-test.ps1` on this computer |
| A2 | Set `MFA_ENCRYPTION_KEY` (32+ random characters) for **Production** in Vercel | Owner | Vercel › Project › Settings › Environment Variables. Keep a copy in a password manager: if it changes, everyone must set up two-factor again |
| A3 | Check that `AUTH_SECRET` in production is 32+ characters and not shared with Preview | Owner | Same screen. Production refuses to sign sessions with a shorter secret |
| A4 | Check that production database variables are **not** also set for Preview/Development | Owner | Same screen. Earlier notes suggested they may be shared |
| A5 | Make sure `DATABASE_URL` and `DATABASE_URL_UNPOOLED` contain `sslmode=require` | Owner | Neon gives this by default. Keep `require` on the unpooled URL until `verify-full` has been tested with Prisma migrate |
| A6 | Optional: set `RESEND_API_KEY`, `EMAIL_FROM`, `SECURITY_ALERT_EMAIL` | Owner | Without them, password reset works only through links a Super Admin creates, and alerts go only to the Vercel logs |
| A7 | Optional: set `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Owner | Without them the Postgres limiter is used, which is fine at this store's traffic |
| A8 | Review the two migrations: `20261216120000_admin_roles`, `20261216120100_admin_security` | Owner / reviewer | Additive. They add columns, tables and the audit trigger, and change two log foreign keys to RESTRICT |
| A9 | Review the pull request and the penetration-test report | Owner | `docs/ADMIN-PENETRATION-TEST-REPORT.md` |

## B. Release (only with approval)

1. Merge the branch into `main`.
2. Deploy with `npx vercel@67 deploy --prod --yes`. The production build runs `prisma migrate deploy`, and preview builds no longer touch the database.
3. Make the owner a Super Admin straight after the deploy. Until then nobody can reach the Security screens:
   ```
   npx tsx --conditions=react-server scripts/admin-account.ts make-super --email <owner email> --apply --allow-remote
   ```
4. Sign in as the owner. Set up two-factor (`/admin/mfa-setup`) and **save the recovery codes** somewhere safe and offline.
5. Check the site: the home page, shop, a product page, checkout, `/admin`, Settings › Security, and the audit log showing the sign-in.

## C. Right after the release

| # | Item | Who |
|---|---|---|
| C1 | **Change the passwords of every existing admin account.** The old sample passwords are still in git history, so any environment that ever used them is exposed. The new policy refuses those passwords | Owner (Security page) or a Super Admin reset link |
| C2 | Review the list of admin accounts. Disable any you don't recognise, and give each person the smallest role that fits | Owner, Settings › Security › Administrators |
| C3 | Have every admin with a two-factor role (Admin, Staff, Order Manager, Support) sign in and set up two-factor | Each admin |
| C4 | Check the audit log for unexpected `ACCESS_DENIED`, `LOGIN_LIMIT` or `LOGIN_ATTACK` rows during the first days | Owner |
| C5 | Check that a Super Admin can create a reset link, and that it works once only | Owner |

## D. Owner decisions still open

| # | Decision | Notes |
|---|---|---|
| D1 | **Plain-text database dumps in `backups/`** (12 files, 4 from production) | Encrypt them with `backup-encrypt.ps1`, or delete them. Nothing was touched without approval |
| D2 | **Least-privilege database role** (`scripts/security/db-roles.sql`) | Makes the log tables insert-only for the app and limits which `User` columns it can change. Needs a Neon role and new connection strings. The script assumes the database is `neondb` |
| D3 | **Automatic expiry of unpaid real orders** | Right now unpaid orders hold stock until cancelled. The per-contact caps limit abuse but don't remove it |
| D4 | **Retention** of audit logs, sign-in history and customer data | Nothing is deleted automatically. Decide how long to keep them and add it to the privacy policy (there is no privacy page yet) |
| D5 | **Upstash Redis** | Optional; see A7 |
| D6 | **Email provider** | Optional; see A6 |

## E. Accounts outside the code (cannot be checked from the repository)

- **Vercel:** two-factor on every team member's account. Remove people who no longer need access. Check deployment protection on previews.
- **Neon:** two-factor on the account. Check the IP allow-list if your plan offers it. Rotate the database password if it was ever shared.
- **Cloudinary:** two-factor. The API secret is only in Vercel variables. Restrict unsigned upload presets if any exist.
- **GitHub:** two-factor. Keep the repository private, and use branch protection on `main`.
- **Domain registrar (when a custom domain is added):** two-factor and transfer lock. HSTS covers subdomains, so every subdomain must serve https.

## F. Dependencies

- `npm audit --omit=dev` shows 4 high advisories in the Prisma CLI (`effect`, `mysql2`), used only during build and migration. The only fix offered downgrades Prisma to 6.x. Re-check when Prisma releases an update: `npm audit`, then `npm audit fix` (never `--force` without review).
- Re-run `npm audit` before every release.

## G. When online payment (Razorpay) is added

Razorpay is **not implemented** yet; payment status is recorded by hand. Before taking card or UPI payments online:

- create orders server-side, with the amount taken from the database and never from the browser
- verify the payment signature (`razorpay_signature`) on the server with the key secret
- verify webhooks with the webhook secret, and make them idempotent by payment id
- mark an order paid only after the signature or webhook check, inside a transaction, and audit it
- keep the key secret and webhook secret in Vercel variables only, never in client code
- use test keys on Preview and live keys on Production only
- give refunds through Razorpay `payments.refund` permission plus a fresh identity check, as today

## H. Regular routine

- **Monthly:** review admin accounts and roles; read the audit log's WARNING and ALERT rows; run an encrypted backup and a restore test.
- **Every release:** run `npm audit`, `npx tsc --noEmit`, `npx vitest run` and `next build`. Then check the browser console on the home page and `/admin` for CSP errors.
- **When someone leaves:** disable their account (this ends their sessions at once). Remove them from Vercel, Neon, Cloudinary and GitHub. Rotate any secret they could see.
