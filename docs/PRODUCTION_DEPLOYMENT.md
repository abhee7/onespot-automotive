# Production Deployment

## Current production
- **Host:** Vercel project `abhee7s-projects/onespot-automotive`, functions in `lhr1` (London) next to the database.
- **Database:** Neon Postgres (`eu-west-2`), connected through Vercel Storage (no variable prefix).
- **Planned:** moving the database to Supabase. The code is prepared and **nothing has been moved**. Setup:
  `SUPABASE_SETUP.md`. The day itself: `SUPABASE_PRODUCTION_CUTOVER.md`. The way back: `SUPABASE_ROLLBACK.md`.
- **URL:** https://onespot-automotive.vercel.app (no custom domain yet).
- **Build:** `vercel.json` → `npm run vercel-build` = `prisma generate`, then `prisma migrate deploy` **only when
  `VERCEL_ENV=production`** (`scripts/security/migrate-production.mjs`), then `next build`. Preview deployments never
  change the database; a preview of code that needs a new migration will fail against the old database until the
  release is approved and deployed to production.
- **Start:** managed by Vercel (`next start` equivalent).

> The brief named **Render** as the preferred host. The project is already live and verified on Vercel + Neon, so
> Vercel remains the documented production host. A Render alternative is described below; switching is optional and
> requires your approval.

## Release procedure (requires owner approval each time)
1. `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` → `npm run build` (all must pass).
2. **Encrypted backup of production** (the connection string stays out of the command line):
   ```powershell
   $env:BACKUP_DATABASE_URL = "<DATABASE_URL_UNPOOLED value>"
   .\scripts\security\backup-encrypt.ps1          # writes backups\onespot-<host>-<time>.dump.gpg + .counts.json
   Remove-Item Env:BACKUP_DATABASE_URL
   ```
   Now and then prove a backup restores: `.\scripts\security\restore-test.ps1 -File <the .dump.gpg>` (local PostgreSQL
   only; it restores into a throwaway database, compares row counts and drops it).
3. **Migrate (controlled pre-deploy step):** `npx prisma migrate deploy` against `DATABASE_URL_UNPOOLED`
   (never `migrate reset`, never `db push` in production; `npm run db:reset` refuses any non-local database).
   The production build also runs `migrate deploy`, which does nothing when migrations are already applied.
4. Deploy: `npx vercel deploy --prod`.
5. Post-deploy checks: storefront routes 200 with no error boundaries, `/admin` redirects to login, sitemap domain,
   and the security headers: `curl -sI https://<site>/ | findstr /i "content-security-policy strict-transport x-frame"`.
   Open the shop and an admin page with the browser console open: there must be no "Content Security Policy" errors
   (a single notice about `eval` from the form library is expected and harmless).
6. **Catalogue import on production** (after step 4, so the storefront already enforces publish rules):
   `npx tsx scripts/catalogue-sync.ts --import-ready` with production `DATABASE_URL_UNPOOLED` → products arrive as
   **DRAFT**, invisible until published in Admin.

## Pausing the shop
Set `MAINTENANCE_MODE` to `on` in Vercel (Production) and redeploy: pages stay readable, but orders, forms, customer
accounts and the admin are paused. `shop` keeps the admin open. Remove it and redeploy to reopen. Older deployments keep
their own settings, so their own addresses are not paused.

## Render alternative (not active)
| Setting | Value |
|---|---|
| Service | Web Service, Node 22, region Singapore |
| Build | `npm ci && npx prisma generate && npm run build` |
| Pre-deploy | `npx prisma migrate deploy` |
| Start | `npm run start` |
| Database | Render PostgreSQL or keep Neon (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`) |
| Env | same as `.env.example`; Render's filesystem is also ephemeral → Cloudinary required |
Remove `vercel.json`-specific assumptions only if switching; DNS changes need approval.

## Security release notes (admin hardening)
- **Before the first deploy with two-factor sign-in:** set `MFA_ENCRYPTION_KEY` in Vercel (production), and optionally
  `RESEND_API_KEY`, `EMAIL_FROM`, `SECURITY_ALERT_EMAIL`, `UPSTASH_REDIS_REST_*` (`docs/ENVIRONMENT_SETUP.md`).
- The migrations `20261216120000_admin_roles` and `20261216120100_admin_security` are additive (new roles, tables and
  columns) except that price and stock history now block deleting a product that has history.
- **After it is live, make the owner Super Admin** (no one is Super Admin until then, and the security screens are
  Super Admin only): with the production `DATABASE_URL_UNPOOLED` in `.env` or the window,
  `npx tsx --conditions=react-server scripts/admin-account.ts make-super --email <owner email>` (dry run), then the same
  with `--apply --allow-remote`. The owner then signs in and sets up two-factor sign-in.
- Two-factor sign-in is optional since 2026-12-26 (`src/lib/auth/mfa-policy.ts`); switch it on under Settings > Security.
- Every page now has a content security policy with a per-request nonce. Pages are rendered per request anyway; the
  built-in 404 page was made per-request too. Strict-Transport-Security is sent by production builds; it includes
  subdomains, so once a custom domain is added every subdomain of it must serve https.
- A reviewed least-privilege database login is proposed in `scripts/security/db-roles.sql` (not applied).

## Domain (when ready — needs approval)
Add the domain in Vercel → Domains, create the records Vercel shows (A `76.76.21.21` for apex or CNAME
`cname.vercel-dns.com` for `www`), set `NEXT_PUBLIC_SITE_URL`, redeploy. Remove `robots: noindex` from
`src/app/layout.tsx` only when the real catalogue is published.

## Integration roadmap (not implemented — each needs accounts/credentials)
| Integration | Scope | Prerequisites |
|---|---|---|
| **Razorpay** | server-side order creation, checkout widget, `razorpay_signature` verification, webhook (`payment.captured`, `payment.failed`) signature verification, idempotency key per order, reconciliation job, order/payment status sync | Razorpay account, **test** keys first; live keys only with approval |
| **Shiprocket** | token auth + refresh, pincode serviceability & rates at checkout, shipment + AWB + label creation from Admin → Orders, tracking, cancellation | Shiprocket account, pickup address, test workflow; no real dispatch without approval |
| **Upstash Redis** | implemented (optional): shared rate-limit counters; without it the database keeps them | Upstash database URL + token |
| **Resend** | admin password reset and security alerts implemented; order confirmation and enquiry acknowledgement still planned | verified sending domain, API key |
| **Sentry** | implemented (optional): server/client error monitoring, see `SENTRY-SETUP.md` | Sentry project DSN and, for readable stack traces, an organisation token |
| Build Your Bike / comparison / bundles | new storefront features | product data must be published first |

## Never without approval
Public launch announcements, DNS changes, enabling live payments, real shipments, deleting production data.
