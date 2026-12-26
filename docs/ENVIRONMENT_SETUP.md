# Environment Setup

Template: `.env.example`. Real values live in `.env` (local, git-ignored) and in the hosting provider's encrypted
environment settings (Vercel → Project → Settings → Environment Variables). Never commit `.env*` (except the example),
never print secrets in reports.

## Variables in use today
| Variable | Required | Where it comes from | Notes |
|---|---|---|---|
| `DATABASE_URL` | yes | Neon (via Vercel Storage integration) / local Postgres | pooled URL used by the app. For a remote database it must be encrypted: the app **refuses** `sslmode=disable`, `sslmode=no-verify` or `ssl=false`, and warns when `sslmode` is missing. Use `sslmode=verify-full` (Neon's `sslmode=require` also works: the current driver checks the certificate for it too) |
| `DATABASE_URL_UNPOOLED` | prod | Neon integration | direct URL; preferred by Prisma CLI, seed, cleanup, import and account scripts |
| `DATABASE_CA_CERT` | with Supabase | Supabase → Database Settings → SSL Configuration | the certificate authority of a database that uses its own, as text or in base64 (one line). Public, not a secret. Leave empty for Neon and locally. See `SUPABASE_SETUP.md` |
| `DATABASE_POOL_MAX` | no | you choose | connections each running copy of the website may open, 1 to 20 (default 5) |
| `MAINTENANCE_MODE` | no | you choose | `on` pauses orders, forms, customer accounts and the admin; `shop` leaves the admin working. Pages stay readable and a bar explains it. Empty: normal. Needs a redeploy |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `CUSTOMER_ACCOUNTS` | no | Supabase → API Keys | sign-in with Supabase, see `SUPABASE-ACCOUNTS.md`. Never the secret key |
| `AUTH_SECRET` | yes | generate (48 random bytes hex) | signs the session cookie. Set as a **Sensitive** variable; separate values per environment. Changing it signs everyone out |
| `MFA_ENCRYPTION_KEY` | **yes in production** | generate like `AUTH_SECRET` (at least 32 characters) | encrypts stored authenticator secrets. Without it they are encrypted with a key derived from `AUTH_SECRET`, so changing `AUTH_SECRET` would then also break everyone's authenticator. Never change it casually: a new value means every admin sets up their authenticator again |
| `NEXT_PUBLIC_SITE_URL` | recommended | your domain | defaults to Vercel production domain; used in password-reset emails |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | no | business | Admin → Settings value wins |
| `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` | **yes for product images** | Cloudinary dashboard → Settings → API keys | without them imported products cannot be published (no Onespot-hosted images). The cloud name is also read **at build time**: the site then only shows Cloudinary images from this account |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Resend dashboard (verified sending domain) | sends "Forgot password" links and security alerts. Without them nothing is emailed; a Super Admin creates reset links instead |
| `SECURITY_ALERT_EMAIL` | no | you choose | receives alerts: a new Super Admin, two-factor switched off or reset, recovery code used, repeated failed sign-ins. Needs the two Resend values |
| `NEXT_PUBLIC_SENTRY_DSN` | no | Sentry → Project Settings → Client Keys (DSN) | error monitoring, see `SENTRY-SETUP.md`. Not a secret. Read **at build time**: redeploy after changing it. Empty: monitoring is off and nothing else changes |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | no | Sentry → Settings (organisation slug, project slug, organisation token) | readable stack traces: source maps are uploaded during the Vercel build and deleted. The token is a secret, used only while building |
| `SENTRY_TEST_PAGE` | no | you choose | `true` opens `/monitoring-test` on a preview; never works on the live site |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no | Upstash console → Redis → REST API | shared rate-limit counters. Without them the database keeps the counters (works, slightly slower); a Redis outage falls back to the database |
| `TRUST_PROXY` | no | — | `true` only when the app runs behind your own proxy that overwrites `X-Forwarded-For` / `X-Real-IP`. Not needed on Vercel |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_STAFF_PASSWORD` | first run only | you choose | used only on a database with no admin yet; the first account becomes Super Admin. Locally they may be empty (random passwords are printed once). On a remote database nothing is created without them |

Vercel system variables used automatically: `VERCEL`, `VERCEL_ENV` (database migrations run only when it is
`production`), `VERCEL_URL`, `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL`.

Removed: `SHOW_DEMO_CREDENTIALS` (the sign-in page no longer shows sample logins).

## Variables used only by scripts on your computer (never on Vercel)
| Variable | Used by |
|---|---|
| `BACKUP_DATABASE_URL` | `scripts/security/backup-encrypt.ps1` — set in the PowerShell window, removed afterwards |
| `RESTORE_DATABASE_URL` | `scripts/security/restore-test.ps1` — must point to PostgreSQL on this computer |
| `SOURCE_DATABASE_URL`, `TARGET_DATABASE_URL`, `TARGET_POOLED_URL` | `scripts/supabase/*`, from `.env.migration` (git-ignored). See `SUPABASE_DATA_MIGRATION.md` |

## Reserved for planned integrations (not implemented yet)
`RAZORPAY_*`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `SHIPROCKET_*`, `BUSINESS_*`.
Setting them currently has no effect — see `docs/PRODUCTION_DEPLOYMENT.md` → *Integration roadmap*.

## Setting a variable on Vercel (CLI)
```powershell
npx vercel env add MFA_ENCRYPTION_KEY --environment production --sensitive
npx vercel env add CLOUDINARY_CLOUD_NAME --environment production --value "<value>" --yes
```
Type secret values at the prompt rather than on the command line, so they do not end up in your shell history.
Redeploy afterwards (`npx vercel deploy --prod`, with approval) — environment changes apply to new deployments only.
