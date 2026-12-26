# Onespot Automotive — Storefront & Admin

> **BUILT FOR RIDERS. MADE FOR THE ROAD.**
> Premium motorcycle accessories & modifications · Pune, Maharashtra

E-commerce storefront and admin dashboard for **Onespot Automotive**. Demo data has been removed
(`docs/DEMO_DATA_CLEANUP.md`); the real catalogue is imported from the supplier's public catalogue as **drafts** and
only goes live after an admin approves the Onespot price, uploads authorised images and publishes it
(`docs/ADMIN_GUIDE.md`). Checkout is still **demo mode** (no payments) until Razorpay is integrated.

**Catalogue import**: robots-compliant extractor (`scripts/red-rooster/extract.ts`) → staging with validation,
duplicate detection, category & fitment mapping (`scripts/catalogue-sync.ts`, Admin → Catalogue import) → draft
products with variants, source provenance (source vs Onespot pricing kept separate), image-permission states,
unverified imported fitment, price-change audit log, publish checklist, CSV/JSON exports and an activity log.

---

## Features

**Storefront**: cinematic homepage · shop with search, category/brand/price/availability/bike filters and sorting ·
category pages · product detail (gallery, specs, INR pricing & discount, stock, Brand → Model → Year compatibility,
quantity, add to cart, buy now, WhatsApp enquiry, related products) · modification portfolio & build pages ·
Our Work · About · Contact (enquiry form) · persistent cart & wishlist · demo checkout with server-side price
validation · header search (Ctrl/⌘ K).

**Brands we deal in**: white logo wall on the homepage (2 / 4 / 6 per row), `/brands` and `/brands/[slug]` (brand
products or a "coming soon" WhatsApp prompt); logos, names, display order and visibility managed in Admin → Brands.

**Shop by Bike**: homepage selector (Brand → Model → Year → *Find accessories*) · listing per bike at
`/shop-by-bike/[brand]/[model]/[year]` showing only products with a recorded fitment covering that model year (search,
category facets, price, sort, availability, empty state with WhatsApp enquiry) · **My Garage** (saved bikes in
localStorage, shown in the header, account-ready shape) · product pages show **Compatible with** (brand / model / year
range, Sample vs Verified) and **Check fitment** against the rider's bike.

**Admin (`/admin`)**: overview KPIs and sales chart · products (CRUD, images, pricing, discount, stock,
multi-bike compatibility with year ranges) · **motorcycles** (manufacturers + models + production years, search/filter,
compatible-product counts) · categories · brands · inventory with low-stock alerts and logs · orders (search, filter, status) ·
customers with order history · enquiries · modifications (CRUD + gallery) · reviews moderation · media library
(Cloudinary or local uploads) · store settings (business info, WhatsApp, social, shipping, announcement).

**Security**: admin roles with a permission per action (Super Admin, Admin, Staff, Inventory / Order / Content Manager,
Support) · two-factor sign-in (authenticator app + one-time recovery codes), optional for each person, or required by one setting for every role that sees customers or money · server-side sessions that can be ended per device · bcrypt password hashes and a password policy · rate limits
shared by all servers · append-only audit log with email alerts · per-request content security policy with a nonce and
browser security headers · checked image uploads (real type, size, pixels, hidden code, camera/GPS data removed) ·
image downloads only from allowed supplier sites · Zod validation on all inputs · prices and stock always recomputed on
the server. Details: `docs/ADMIN_GUIDE.md` → *Security*.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · Lucide · Framer Motion ·
Prisma 7 + PostgreSQL · React Hook Form + Zod · Recharts · Zustand · Cloudinary (optional) · Vercel.

## Getting started (local)

Requirements: Node.js 20+ (tested on 22), PostgreSQL 14+.

```bash
npm install                     # also runs `prisma generate`
cp .env.example .env            # then edit DATABASE_URL and AUTH_SECRET
npm run db:deploy               # apply migrations (or `npm run db:migrate` while developing)
npm run db:seed                 # non-destructive bootstrap: settings, first users, categories, motorcycles, brands
npx tsx scripts/catalogue-sync.ts --import-ready   # stage the supplier catalogue and import it as drafts
npm run dev                     # http://localhost:3000
```

### First sign-in (local)

On an empty database the seed creates two accounts: `SEED_ADMIN_EMAIL` (default `admin@onespot.demo`) as **Super
Admin**, and `staff@onespot.demo` as Staff. There are no built-in passwords: set `SEED_ADMIN_PASSWORD` /
`SEED_STAFF_PASSWORD`, or leave them empty and the seed makes random ones and prints them **once**, in your own
terminal, for a database on this computer only. At the first sign-in you set up two-factor sign-in with an authenticator
app. Once any admin exists the seed never adds or changes accounts.

On an existing database, make yourself Super Admin with
`npx tsx --conditions=react-server scripts/admin-account.ts make-super --email you@example.com --apply`
(see `docs/ADMIN_GUIDE.md` → *Security*).

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `DATABASE_CA_CERT` / `DATABASE_POOL_MAX` | no | For Supabase: its certificate, and the connection limit (`docs/SUPABASE_SETUP.md`) |
| `MAINTENANCE_MODE` | no | `on` pauses orders, forms and the admin; `shop` leaves the admin open |
| `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` / `CUSTOMER_ACCOUNTS` | no | Sign-in with Supabase (`docs/SUPABASE-ACCOUNTS.md`) |
| `AUTH_SECRET` | yes | Long random string used to sign admin sessions |
| `NEXT_PUBLIC_SITE_URL` | prod | Public URL, used in WhatsApp product links & metadata |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | no | Fallback WhatsApp number (digits, country code first). The number saved in **Admin → Settings** takes precedence |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | no | Enables Cloudinary uploads. Without them, uploads go to `public/uploads` (local dev only) |
| `MFA_ENCRYPTION_KEY` | prod | Encrypts stored authenticator secrets (32+ characters) |
| `RESEND_API_KEY` / `EMAIL_FROM` | no | Sends password-reset links and security alerts |
| `SECURITY_ALERT_EMAIL` | no | Where security alerts go |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | no | Shared rate-limit counters (else the database keeps them) |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_STAFF_PASSWORD` | no | First accounts on an empty database only |

See `.env.example`.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route type generation + `tsc --noEmit` |
| `npm run db:migrate` | Create/apply a migration in development |
| `npm run db:deploy` | Apply migrations (production) |
| `npm run db:seed` | Non-destructive bootstrap (never deletes; creates the first users only while there is no admin) |
| `npm run db:reset` | Erase and rebuild the **local** database (refuses any database not on this computer) |
| `npm run admin:account -- <list\|make-super\|reset-link\|reset-mfa> --email …` | Administrator accounts from the command line (dry run unless `--apply`) |
| `scripts/security/backup-encrypt.ps1` / `restore-test.ps1` | Encrypted backup, and a restore test on this computer |
| `npx tsx scripts/supabase/<name>` | Copy the database to another server and check it (`docs/SUPABASE_DATA_MIGRATION.md`) |
| `npm test` | Unit tests (vitest) — import pipeline, fitment normaliser, pricing/publish rules |
| `npx tsx scripts/red-rooster/extract.ts` | Re-extract the supplier's public catalogue → `data/red-rooster-products.{json,csv}` |
| `npx tsx scripts/catalogue-sync.ts [--import-ready]` | Sync the extract into staging; optionally import READY rows as drafts |
| `npx tsx scripts/cleanup-demo.ts [--apply]` | Flag-based demo-data removal (dry run by default; back up first; `--allow-remote` for a remote database) |
| `npm run db:sync-brands` | Upsert "Brands we deal in" + attach logos found in `public/images/brands/` (non-destructive) — see `docs/BRAND-LOGOS.md` |

## Project structure

```
prisma/            schema.prisma, migrations, seed.ts (bootstrap), seed-data/ (categories, motorcycles, brands)
data/              supplier catalogue extract (red-rooster-products.json / .csv)
scripts/           extractor, catalogue sync/import CLI, demo cleanup
src/app/(store)/   storefront routes
src/app/admin/     admin dashboard (protected)
src/app/api/       route handlers (search, uploads, …)
src/actions/       server actions (storefront + admin)
src/components/    ui/ (shadcn), layout/, home/, products/, cart/, admin/, shared/ …
src/services/      data access (catalogue + admin queries)
src/lib/           db client, auth, formatting, WhatsApp, settings, client stores
src/validations/   Zod schemas
docs/              PROJECT_AUDIT, ARCHITECTURE, DATABASE_MIGRATION, ADMIN_GUIDE, ENVIRONMENT_SETUP,
                   PRODUCTION_DEPLOYMENT, IMAGE_PERMISSION_WORKFLOW, DEMO_DATA_CLEANUP, RED_ROOSTER_CATALOGUE_AUDIT,
                   RED_ROOSTER-IMPORT-REPORT, QA_REPORT, TESTING (earlier QA), DESIGN, BRAND-LOGOS, DEMO-WALKTHROUGH
```

## Live demo

**https://onespot-automotive.vercel.app** — Vercel project `abhee7s-projects/onespot-automotive`, functions in `lhr1`
(London, next to the Neon database in `eu-west-2`). There is no demo-credentials box any more; each person has their
own account and two-factor sign-in. Redeploy with `npx vercel deploy --prod` (only with the owner's approval).

Notes from the first deploy:
- When connecting the Neon store, leave the **environment variable prefix empty** and include Development, so the app
  gets `DATABASE_URL` / `DATABASE_URL_UNPOOLED` (Prisma CLI uses the unpooled URL automatically).
- Image uploads in admin need the `CLOUDINARY_*` variables on Vercel (read-only filesystem); without them the upload
  button explains this and pasting an image URL still works.

**Moving to Supabase** is prepared but not done: the live shop still uses Neon. Start with
`docs/SUPABASE_MIGRATION_AUDIT.md` and `docs/SUPABASE_SETUP.md`.

## Deployment (Vercel)

1. Create a hosted PostgreSQL database (Neon, Supabase or Prisma Postgres) and copy its connection string.
2. Import the repository in Vercel. Framework preset: **Next.js**.
3. Set environment variables: `DATABASE_URL`, `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `NEXT_PUBLIC_SITE_URL`, the three
   `CLOUDINARY_*` keys (Vercel's filesystem is read-only, so local uploads do not persist), and optionally
   `NEXT_PUBLIC_WHATSAPP_NUMBER`, `RESEND_API_KEY` / `EMAIL_FROM`, `SECURITY_ALERT_EMAIL` (`docs/ENVIRONMENT_SETUP.md`).
4. Set the **Build Command** to `npm run vercel-build` (`prisma generate`, then `prisma migrate deploy` **only for the
   production deployment**, then `next build`; preview builds never change the database).
5. Seed once from your machine against the production database with `SEED_ADMIN_PASSWORD` set (nothing is created
   without it on a remote database).
6. Sign in at `/admin/login`, set up two-factor sign-in, then review the store settings.

## Before going live (replace demo content)

- Business phone, WhatsApp, email, address and social links → **Admin → Settings**.
- ~~Replace sample brands, products, prices, images and reviews~~ — done: demo data removed; publish reviewed real
  products from Admin → Catalogue import / Products.
- Verify each motorcycle fitment and tick **Verified** in the product's compatibility editor.
- Integrate a real payment gateway (Razorpay/Stripe) — the checkout currently creates demo orders only.
- Replace Unsplash demo photography with Onespot's own images.
- Remove the `robots: noindex` metadata in `src/app/layout.tsx`.

## Image credits

Demo photography from [Unsplash](https://unsplash.com) under the Unsplash License. See `docs/image-pool.md`.
