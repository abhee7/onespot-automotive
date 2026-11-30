# Production Deployment

## Current production
- **Host:** Vercel project `abhee7s-projects/onespot-automotive`, functions in `lhr1` (London) next to the database.
- **Database:** Neon Postgres (`eu-west-2`), connected through Vercel Storage (no variable prefix).
- **URL:** https://onespot-automotive.vercel.app (no custom domain yet).
- **Build:** `vercel.json` → `npm run vercel-build` = `prisma generate && prisma migrate deploy && next build`.
- **Start:** managed by Vercel (`next start` equivalent).

> The brief named **Render** as the preferred host. The project is already live and verified on Vercel + Neon, so
> Vercel remains the documented production host. A Render alternative is described below; switching is optional and
> requires your approval.

## Release procedure (requires owner approval each time)
1. `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` → `npm run build` (all must pass).
2. **Backup production:** `pg_dump --dbname="<DATABASE_URL_UNPOOLED>" -Fc --no-owner -f backups/production-<date>.dump`.
3. **Migrate (controlled pre-deploy step):** `npx prisma migrate deploy` against `DATABASE_URL_UNPOOLED`
   (never `migrate reset`, never `db push` in production). `vercel-build` also runs `migrate deploy` idempotently.
4. Deploy: `npx vercel deploy --prod`.
5. Post-deploy checks: storefront routes 200 with no error boundaries, `/admin` redirects to login, sitemap domain.
6. **Catalogue import on production** (after step 4, so the storefront already enforces publish rules):
   `npx tsx scripts/catalogue-sync.ts --import-ready` with production `DATABASE_URL_UNPOOLED` → products arrive as
   **DRAFT**, invisible until published in Admin.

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

## Domain (when ready — needs approval)
Add the domain in Vercel → Domains, create the records Vercel shows (A `76.76.21.21` for apex or CNAME
`cname.vercel-dns.com` for `www`), set `NEXT_PUBLIC_SITE_URL`, redeploy. Remove `robots: noindex` from
`src/app/layout.tsx` only when the real catalogue is published.

## Integration roadmap (not implemented — each needs accounts/credentials)
| Integration | Scope | Prerequisites |
|---|---|---|
| **Razorpay** | server-side order creation, checkout widget, `razorpay_signature` verification, webhook (`payment.captured`, `payment.failed`) signature verification, idempotency key per order, reconciliation job, order/payment status sync | Razorpay account, **test** keys first; live keys only with approval |
| **Shiprocket** | token auth + refresh, pincode serviceability & rates at checkout, shipment + AWB + label creation from Admin → Orders, tracking, cancellation | Shiprocket account, pickup address, test workflow; no real dispatch without approval |
| **Upstash Redis** | replace in-memory login/form rate limits with shared sliding windows | Upstash database URL + token |
| **Resend** | order confirmation, enquiry acknowledgement, admin password reset | verified sending domain, API key |
| **Sentry** | server/client error monitoring, release tracking | Sentry project DSN |
| Build Your Bike / comparison / bundles | new storefront features | product data must be published first |

## Never without approval
Public launch announcements, DNS changes, enabling live payments, real shipments, deleting production data.
