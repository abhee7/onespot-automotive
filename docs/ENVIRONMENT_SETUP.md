# Environment Setup

Template: `.env.example`. Real values live in `.env` (local, git-ignored) and in the hosting provider's encrypted
environment settings (Vercel → Project → Settings → Environment Variables). Never commit `.env*` (except the example),
never print secrets in reports.

## Variables in use today
| Variable | Required | Where it comes from | Notes |
|---|---|---|---|
| `DATABASE_URL` | yes | Neon (via Vercel Storage integration) / local Postgres | pooled URL used by the app |
| `DATABASE_URL_UNPOOLED` | prod | Neon integration | direct URL; preferred by Prisma CLI, seed, cleanup and import scripts |
| `AUTH_SECRET` | yes | generate (48 random bytes hex) | set as a **Sensitive** variable; separate values per environment |
| `NEXT_PUBLIC_SITE_URL` | recommended | your domain | defaults to Vercel production domain |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | no | business | Admin → Settings value wins |
| `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` | **yes for product images** | Cloudinary dashboard → Settings → API keys | without them imported products cannot be published (no Onespot-hosted images) |
| `SEED_ADMIN_EMAIL/PASSWORD`, `SEED_STAFF_PASSWORD` | first run | you choose | only used when the user does not exist yet; production logins are kept in the git-ignored `.env.vercel-admin` |
| `SHOW_DEMO_CREDENTIALS` | no | — | `true` shows the demo login box |

Vercel system variables used automatically: `VERCEL`, `VERCEL_URL`, `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL`.

## Reserved for planned integrations (not implemented yet)
`RAZORPAY_*`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `SHIPROCKET_*`, `UPSTASH_REDIS_REST_*`, `RESEND_API_KEY`, `EMAIL_FROM`,
`SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `BUSINESS_*`. Setting them currently has no effect — see
`docs/PRODUCTION_DEPLOYMENT.md` → *Integration roadmap*.

## Setting a variable on Vercel (CLI)
```powershell
npx vercel env add CLOUDINARY_CLOUD_NAME --environment production --value "<value>" --yes
npx vercel env add CLOUDINARY_API_SECRET --environment production --value "<value>" --sensitive --yes
```
Redeploy afterwards (`npx vercel deploy --prod`) — environment changes apply to new deployments only.
