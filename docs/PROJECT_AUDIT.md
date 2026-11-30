# Onespot Automotive — Project Audit

**Date:** 30 Nov 2026 · **Commit audited:** `1933d46` (clean tree apart from untracked AI-tool skill folders)
**Purpose:** baseline before the *Real Catalogue Migration / Demo Data Removal / Red Rooster Integration* work.

---

## 1. Architecture (as built)

| Layer | Implementation |
|---|---|
| Framework | Next.js 16.4 App Router (Turbopack), React 19.3, TypeScript strict |
| UI | Tailwind CSS v4 (variable-backed tokens), shadcn/ui (radix), lucide, framer-motion, Recharts |
| Data | PostgreSQL + Prisma 7 (`prisma-client` generator → `src/generated/prisma`, `@prisma/adapter-pg`) |
| Auth | Custom: bcrypt + HS256 JWT in HttpOnly cookie (`jose`), `src/proxy.ts` gate + DB-fresh `requireRole` guards in every admin page/action/route |
| Media | `/api/admin/upload` → Cloudinary when `CLOUDINARY_*` set, else `public/uploads` (local dev only; returns 503 on Vercel without Cloudinary) |
| Client state | zustand stores persisted to localStorage: cart, wishlist, **My Garage** |
| Hosting | **Vercel** (`abhee7s-projects/onespot-automotive`, region `lhr1`) + **Neon** Postgres (`eu-west-2`), live at https://onespot-automotive.vercel.app |
| Local dev | PostgreSQL 18 (`onespot` DB, trust auth) |

## 2. Existing functionality

**Storefront:** home (hero, Shop by Bike selector, category mosaic, featured, modification showcase, brand logo wall, gallery, sample reviews), `/shop` (URL-driven search, category / brand / price / availability / bike+year filters, sort, pagination), `/categories[/slug]`, `/brands[/slug]`, `/products/[slug]` (gallery, specs, fitment "Compatible with" + Check Fitment, WhatsApp enquiry, related), `/shop-by-bike/[brand]/[model]/[year]`, `/modifications[/slug]`, `/our-work`, `/about`, `/contact` (enquiry form), `/cart`, `/checkout` (**demo checkout — no payment provider**), `/wishlist`, header search (Ctrl/⌘ K), My Garage, sitemap/robots.

**Admin (`/admin`, NextKit-style theme):** Overview (KPIs, sales chart, live auto-refresh), Products (CRUD, images, pricing, stock, multi-bike compatibility), Categories, Brands (logo wall management), Motorcycles (brands + models + years), Inventory (adjust + logs), Orders (status, cancel→restock), Customers, Enquiries, Modifications, Reviews, Media library, Settings (ADMIN only).

## 3. Database structure (21 models)

`User, Category, Brand, Product, ProductImage, MotorcycleBrand, Motorcycle, Compatibility, Cart, CartItem, Customer, Address, Order, OrderItem, Enquiry, Modification, ModificationImage, Review, InventoryLog, MediaAsset, StoreSetting`

Relevant constraints for cleanup: `OrderItem.productId` → **SetNull** on product delete (order lines keep name/SKU/price snapshot), `Compatibility`, `ProductImage`, `Review(productId)`, `InventoryLog`, `CartItem` → **Cascade**, `Enquiry.productId` → SetNull, `Product.categoryId` → Restrict.

Missing for the new brief (to add, no duplicate models): product publication status, source provenance (source URL / IDs / extracted-at), source vs Onespot pricing split, image permission status, compatibility provenance, import batches/logs, price-change audit log.

## 4. Production integrations

| Integration in the brief | Status in this codebase |
|---|---|
| Razorpay | **Not implemented** — checkout creates demo orders only |
| Shiprocket | **Not implemented** |
| Cloudinary | Implemented for admin uploads; **no credentials configured** locally or on Vercel |
| Upstash Redis | **Not implemented** — login & public-form rate limits are in-memory (per instance) |
| Resend | **Not implemented** — no email sending at all |
| Sentry | **Not implemented** |
| Render | **Not used** — production runs on Vercel + Neon |
| Build Your Bike, product comparison, accessory bundles | **Do not exist** (no code, routes or models) |

Environment variables actually read by the code: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `CLOUDINARY_CLOUD_NAME/_API_KEY/_API_SECRET`, `SEED_ADMIN_EMAIL/_PASSWORD`, `SEED_STAFF_PASSWORD`, `SHOW_DEMO_CREDENTIALS`, plus Vercel system vars.

## 5. Demo data sources

| Source | Content | Flagged? |
|---|---|---|
| `prisma/seed-data/products.ts`, `products-bike-specific.ts` | 40 fictional products (fictional brands, invented prices/specs) | `Product.isSample = true` (40/40) |
| `prisma/seed-data/brands.ts` | 8 fictional brands | `Brand.isSample = true` |
| `prisma/seed-data/reviews.ts` | 10 sample reviews | `Review.isSample = true` |
| `prisma/seed-data/modifications.ts` | 6 sample builds (Unsplash photos) | `Modification.isSample = true` |
| `prisma/seed-data/customers/orders/enquiries.ts` | 12 customers (`@example.com`), 30 orders, 10 enquiries | `Customer.isSample`, `Enquiry.isSample`; orders `isDemo` (note: **every** checkout order is `isDemo`, so sample orders are identified via their sample customer) |
| `prisma/seed.ts` GALLERY + product/modification media | 113 `MediaAsset` rows, all `provider = external` (Unsplash) | by provider/URL host |
| `src/components/home/*` | Hero/category imagery from Unsplash (UI photography, not product photos) | n/a — design assets |
| `docs/image-pool.md` | Unsplash ID pool used by the seed | n/a |

**Genuine assets to preserve:** `public/images/brand/onespot-logo.png` (official logo), `src/app/icon.png`, `apple-icon.png`, `public/images/brands/*` (12 official brand logos, downloaded with approval), 23 real "Brands we deal in" (`Brand.isSample = false`), 10 motorcycle brands / 33 real models, categories (structure), store settings, admin/staff users.

**Current counts (local DB):** products 40 (40 sample) · brands 31 (8 sample) · reviews 10 (10) · modifications 6 (6) · customers 13 (12 sample, 1 created by a test checkout) · orders 31 (all demo) · enquiries 10 (10) · media 113 (all external) · compatibility 77 (all unverified). Production (Neon) was seeded identically on 27 Nov; it may also contain orders/enquiries made by people testing the live site since then.

## 6. Known issues / constraints

- Checkout is demo-only; "real orders" do not exist yet in any environment.
- In-memory rate limiting is per serverless instance (weak on Vercel).
- No email: no order confirmations, no password reset.
- Cloudinary unset → admin uploads unavailable in production.
- Category images & homepage/hero/gallery photography are Unsplash stock (allowed as design imagery, but not product photos).
- Red Rooster product images and descriptions are third-party material: republishing needs Onespot's permission (no reseller relationship is documented).

## 7. Implementation plan (proposed)

| Phase | Work | Owner |
|---|---|---|
| 1 | This audit | Lead |
| 2 | `pg_dump` backups (local + production before any prod change); identify demo rows by flags | Lead / DB agent |
| 3 | Schema additions (additive migration): `Product.status` (DRAFT/NEEDS_REVIEW/PUBLISHED/ARCHIVED), source provenance + source pricing fields, `ProductImage.permission`, `Compatibility.source/evidence`, `ImportBatch`/`ImportItem` (statuses DISCOVERED…ARCHIVED), `PriceChangeLog` | DB agent |
| 3 | Demo cleanup script (dry-run → apply), keeping order snapshots; archive where FK requires; empty states ("Products are being updated. Check back soon.") | DB + Frontend agents |
| 4–5 | Red Rooster extraction → `data/red-rooster-products.{json,csv}` + catalogue audit | Research agent (running) |
| 6–9 | Import engine (validate, dedupe by source URL/SKU, provenance, transaction batches, resume, logs), image-permission states, fitment mapping to existing `Motorcycle` rows (never auto-verified), import as **unpublished** | DB + Fitment agents |
| 10 | Storefront shows only PUBLISHED products with approved Onespot prices & permitted images; unverified-fitment flags | Frontend agent |
| 11 | Admin → Catalogue Import (summary, tabs per status, preview, conflicts, bulk select/import/publish, CSV/JSON export, activity log); price audit log | Admin agent |
| 12 | Regression + new tests | QA agent |
| 13 | Production config/docs for the chosen host; optional integrations per decision | DevOps agent |
| 14–15 | Docs + report; **no production changes, deploys or DNS without approval** | Lead |

## 8. Risks

1. **Content rights** — Red Rooster descriptions/images are copyrighted; storing them as source data for internal review is low risk, publishing them is not without permission. Mitigation: images reference-only + permission workflow; descriptions kept as `source*` fields and require an Onespot-approved description before publishing.
2. **Empty storefront** — removing 40 demo products before real products are approved leaves the shop empty; mitigated by professional empty states, but the live demo experience changes.
3. **Production data loss** — mitigated by `pg_dump` before any destructive step, dry-run reports, flag-based selection only, no `migrate reset`.
4. **Fitment accuracy** — text-derived compatibility is unverified by definition; never auto-verified.
5. **Scope** — Razorpay, Shiprocket, Upstash, Resend, Sentry, Render, Build Your Bike, comparison and bundles are new builds, not "preserve/verify" tasks; each needs accounts/credentials and is a project of its own.
6. **Hosting change** — moving from Vercel to Render means a new service, env setup and DB connection; not needed for the catalogue work.
