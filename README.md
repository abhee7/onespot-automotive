# Onespot Automotive — Demo Storefront & Admin

> **BUILT FOR RIDERS. MADE FOR THE ROAD.**
> Premium motorcycle accessories & modifications · Pune, Maharashtra

A working demonstration of a premium e-commerce website and admin dashboard for **Onespot Automotive**.
All products, brands, prices, reviews, compatibility data, customers and orders are **sample data** created
for presentation. No real payments are processed.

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

**Security**: signed HTTP-only session cookies (jose/HS256) · bcrypt password hashes · `src/proxy.ts` guards
`/admin` · every admin server action and API route re-checks the role server-side · Zod validation on all inputs ·
prices and stock always recomputed on the server.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · Lucide · Framer Motion ·
Prisma 7 + PostgreSQL · React Hook Form + Zod · Recharts · Zustand · Cloudinary (optional) · Vercel.

## Getting started (local)

Requirements: Node.js 20+ (tested on 22), PostgreSQL 14+.

```bash
npm install                     # also runs `prisma generate`
cp .env.example .env            # then edit DATABASE_URL and AUTH_SECRET
npm run db:deploy               # apply migrations (or `npm run db:migrate` while developing)
npm run db:seed                 # load demo data + demo admin accounts
npm run dev                     # http://localhost:3000
```

### Demo accounts (created by the seed)

| Role  | Email                | Password            |
|-------|----------------------|---------------------|
| Admin | `admin@onespot.demo` | value of `SEED_ADMIN_PASSWORD` (default `OnespotDemo@2026`) |
| Staff | `staff@onespot.demo` | `OnespotStaff@2026` |

Staff can manage catalogue, inventory, orders and enquiries; only Admins can change store settings.
**Change these passwords before any public deployment.**

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `AUTH_SECRET` | yes | Long random string used to sign admin sessions |
| `NEXT_PUBLIC_SITE_URL` | prod | Public URL, used in WhatsApp product links & metadata |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | no | Fallback WhatsApp number (digits, country code first). The number saved in **Admin → Settings** takes precedence |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | no | Enables Cloudinary uploads. Without them, uploads go to `public/uploads` (local dev only) |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | no | Credentials for the seeded admin |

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
| `npm run db:seed` | Reset and load demo data (**destructive**) |
| `npm run db:sync-brands` | Upsert "Brands we deal in" + attach logos found in `public/images/brands/` (non-destructive) — see `docs/BRAND-LOGOS.md` |

## Project structure

```
prisma/            schema.prisma, migrations, seed.ts, seed-data/ (demo datasets)
src/app/(store)/   storefront routes
src/app/admin/     admin dashboard (protected)
src/app/api/       route handlers (search, uploads, …)
src/actions/       server actions (storefront + admin)
src/components/    ui/ (shadcn), layout/, home/, products/, cart/, admin/, shared/ …
src/services/      data access (catalogue + admin queries)
src/lib/           db client, auth, formatting, WhatsApp, settings, client stores
src/validations/   Zod schemas
docs/              ARCHITECTURE.md, DESIGN.md, image-pool.md, TESTING.md, DEMO-WALKTHROUGH.md
```

## Live demo

**https://onespot-automotive.vercel.app** — Vercel project `abhee7s-projects/onespot-automotive`, functions in `lhr1`
(London, next to the Neon database in `eu-west-2`). Production admin passwords are random and stored only in the
git-ignored local file `.env.vercel-admin`; the login page's demo-credentials box is hidden in production
(`SHOW_DEMO_CREDENTIALS=true` re-enables it). Redeploy with `npx vercel deploy --prod`.

Notes from the first deploy:
- When connecting the Neon store, leave the **environment variable prefix empty** and include Development, so the app
  gets `DATABASE_URL` / `DATABASE_URL_UNPOOLED` (Prisma CLI uses the unpooled URL automatically).
- Image uploads in admin need the `CLOUDINARY_*` variables on Vercel (read-only filesystem); without them the upload
  button explains this and pasting an image URL still works.

## Deployment (Vercel)

1. Create a hosted PostgreSQL database (Neon, Supabase or Prisma Postgres) and copy its connection string.
2. Import the repository in Vercel. Framework preset: **Next.js**.
3. Set environment variables: `DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`, and optionally
   `NEXT_PUBLIC_WHATSAPP_NUMBER` and the three `CLOUDINARY_*` keys (recommended: Vercel's filesystem is read-only,
   so local uploads do not persist).
4. Set the **Build Command** to `npm run vercel-build` (runs `prisma generate`, `prisma migrate deploy`, `next build`).
5. Seed once from your machine against the production database: `DATABASE_URL=… npm run db:seed`.
6. Sign in at `/admin/login` and change the demo passwords and store settings.

## Before going live (replace demo content)

- Business phone, WhatsApp, email, address and social links → **Admin → Settings**.
- Replace sample brands, products, prices, images and reviews with real data (or remove `isSample` records).
- Verify each motorcycle fitment and tick **Verified** in the product's compatibility editor.
- Integrate a real payment gateway (Razorpay/Stripe) — the checkout currently creates demo orders only.
- Replace Unsplash demo photography with Onespot's own images.
- Remove the `robots: noindex` metadata in `src/app/layout.tsx`.

## Image credits

Demo photography from [Unsplash](https://unsplash.com) under the Unsplash License. See `docs/image-pool.md`.
