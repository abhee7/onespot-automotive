# Onespot Automotive — Architecture & Team Conventions

Owner of this document and of integration: **Main orchestrator**. Agents must read this before writing code.

## Stack (installed — do not add dependencies without asking the orchestrator)
Next.js 16.4 (App Router, Turbopack, React 19.3) · TypeScript strict · Tailwind CSS v4 (CSS-first config in
`src/app/globals.css`, no tailwind.config) · shadcn/ui (radix base, components in `src/components/ui`) ·
lucide-react · framer-motion · zustand (cart/wishlist persistence) · react-hook-form + zod v4 ·
Prisma 7 (`prisma-client` generator → `src/generated/prisma`, pg driver adapter) · PostgreSQL ·
recharts · jose + bcryptjs (auth) · cloudinary (optional uploads) · sonner (toasts).

### Next.js 16 notes (this is NOT Next 14)
- Read `node_modules/next/dist/docs/` when unsure. `middleware.ts` is now **`src/proxy.ts`** exporting `proxy()`.
- `params` and `searchParams` are **Promises**: `export default async function Page({ params }: PageProps<"/products/[slug]">) { const { slug } = await params; }`.
  Global helpers `PageProps<"/route">` and `LayoutProps<"/route">` are available without import.
- `cacheComponents` is **disabled**. Every page/route that reads the database must `export const dynamic = "force-dynamic";`.
- `next lint` no longer exists; use `npm run lint` (eslint CLI). Type-check with `npm run typecheck`.
- `next/image`: remote hosts allowed are `images.unsplash.com` and `res.cloudinary.com`. For local `/uploads/...` use `unoptimized` is not required.

## Design system (brand tokens live in `src/app/globals.css`)
| Token | Value | Tailwind |
|---|---|---|
| Background | #111111 | `bg-ink` / `bg-background` |
| Surface | #1B1B1B | `bg-surface` / `bg-card` |
| Surface 2 | #222222 | `bg-surface-2` |
| Border | #303030 | `border-line` / `border-border` |
| Accent | #FF6B24 | `bg-brand`, `text-brand`, `hover:bg-brand-hover` |
| Text | #FFFFFF | `text-text` / `text-foreground` |
| Muted text | #A1A1AA | `text-text-muted` / `text-muted-foreground` |

Fonts: `font-heading` (Space Grotesk) for headings/labels/prices, `font-sans` (Inter) for body.
Helper classes: `.container-x` (page container), `.eyebrow` (section label), `.display` (uppercase display headline).
Radius is intentionally tight (2–6px). Avoid big rounded cards, heavy gradients, cartoon art, gratuitous motion.
Respect `prefers-reduced-motion` (framer-motion: use `useReducedMotion`).

## Data access
- **Server-only DB client**: `import { db } from "@/lib/db"`.
- **Every connection** (website, scripts, Prisma command line) takes its options from `src/lib/db-connection.ts`:
  certificate check, connection limit, timeout. A test fails when a script connects in another way.
- **Every table has row level security without policies.** Only the owner of the tables, which Prisma connects as, sees
  rows; Supabase's public roles see nothing. A migration that creates a table must enable it for that table too (tested).
- **The browser never talks to the database or to Supabase.** Sign-in, orders and forms run on the server.
- **Maintenance switch**: `src/lib/maintenance.ts`, enforced in `src/proxy.ts`. A new route that writes on GET must be added there.
- **Database host**: Neon today. The move to Supabase is prepared, not done: `docs/SUPABASE_MIGRATION_AUDIT.md`.
- **Storefront reads**: `src/services/catalog.ts` (returns serialisable DTOs in `src/types/index.ts`). Use these; don't query Prisma directly in storefront pages.
- **Store settings**: `getStoreSettings()` from `src/lib/settings.ts` (business name, WhatsApp number, announcement, shipping fees).
- **Storefront mutations** (server actions): `src/actions/storefront.ts` → `placeDemoOrder(customer, items)`, `validateCart(items)`, `submitEnquiry(data)`, `logWhatsAppEnquiry(productId)`. Validation schemas: `src/validations/storefront.ts`.
- **Search API**: `GET /api/search?q=` → `{ items: {id,name,slug,price,image,category}[] }`.
- **Cart/Wishlist**: zustand stores `useCart` (`src/lib/stores/cart.ts`) and `useWishlist` (`src/lib/stores/wishlist.ts`), persisted to localStorage. Guard with `useHydrated()` (`src/hooks/use-hydrated.ts`) before rendering counts.
- **WhatsApp**: `src/lib/whatsapp.ts` → `buildWhatsAppUrl`, `productEnquiryMessage`, `resolveWhatsAppNumber(settings.whatsappNumber)`. Never hard-code a phone number.
- **Formatting**: `src/lib/format.ts` → `formatINR`, `discountPercent`, `stockState`, `imageUrl(url, width)`, `formatDate`.
- **Site constants**: `src/lib/site.ts` → `NAV_LINKS`, `absoluteUrl`, `siteUrl`.

## Demo-content honesty rules
Every product, brand, review, modification and compatibility record is **sample data** (`isSample` / `verified=false`).
- Show a subtle "Sample" / "Demo" label on reviews, brand strip, compatibility tables and the checkout.
- Brand strip must say these are sample brands, not verified partnerships.
- Never invent the business's phone, email, address, partnerships, certifications or real reviews. Contact placeholders read "To be confirmed".
- Checkout shows a clear **DEMO MODE — no payment is taken** notice.

## Admin theme (NextKit look)
The admin UI follows WrapPixel's free **NextKit** admin template visually (Material-style light layout, white 270px
sidebar with section captions, filled-primary active item, soft-shadow 12px cards, title card per page, Plus Jakarta Sans,
primary `#1750EB`, light + dark modes). Only the look was ported — no template code or dependencies (Flowbite, ApexCharts,
Redux, Supabase) were added; everything uses the existing shadcn/Recharts components.
- Brand colour tokens are **variable-backed** (`--ink`, `--surface`, `--line`, `--brand`, `--text`, …) in `globals.css`;
  the storefront keeps the original values, `.admin-theme.light` / `.admin-theme.admin-dark` re-map them for the admin.
- `src/components/admin/admin-theme.tsx` SSRs the mode from the `admin-theme` cookie (no flash), mirrors the classes onto
  `<body>` so portalled dialogs/dropdowns/selects are themed, and provides the header toggle.
- The `dark:` variant is disabled inside `.light` scopes (`@custom-variant dark` in `globals.css`).

## Shop by Bike (fitment system)
- **Data model** (single source of truth, no frontend hard-coding):
  `MotorcycleBrand` (manufacturer: name, slug, sortOrder) 1─* `Motorcycle` (model, global `slug`, URL `modelSlug`,
  production years `yearFrom`..`yearTo|null`, segment, engineCc, imageUrl) 1─* `Compatibility` *─1 `Product`.
  `Compatibility.yearFrom/yearTo` narrow the fitment inside the model's production range; `null` = all years of the model.
  `Compatibility.verified` defaults to `false` — the UI always labels unverified fitment as *sample*.
- **Query semantics** (`src/services/catalog.ts`): `fitmentWhere(motorcycleSlug, year)` → product fits when a row exists
  for that motorcycle and `(yearFrom is null or ≤ year) and (yearTo is null or ≥ year)`. Used by `getProducts({ bike, year })`,
  `getBikeCategoryFacets`, the admin products filter, and mirrored client-side by Check Fitment on product pages.
  Model years offered = `modelYears(yearFrom, yearTo ?? currentYear)`; `getBikeSelection` 404s outside that range.
- **My Garage**: `src/lib/stores/garage.ts` (zustand + localStorage). Shape mirrors a future
  `GarageBike { userId, motorcycleId, year }` table — swap the storage adapter when customer accounts are added.
- **Admin**: `/admin/motorcycles` (brands + models CRUD), product form "Compatible motorcycles" multi-picker; saves replace
  the product's compatibility set in one transaction with server-side year-range validation.
- Migration `20261126120000_shop_by_bike` is data-preserving (old `make` strings → `MotorcycleBrand` rows).

## Routes
Storefront (route group `src/app/(store)`): `/`, `/shop`, `/categories`, `/categories/[slug]`, `/products/[slug]`,
`/modifications`, `/modifications/[slug]`, `/our-work`, `/about`, `/contact`, `/cart`, `/checkout`, `/wishlist`,
`/shop-by-bike`, `/shop-by-bike/[brand]`, `/shop-by-bike/[brand]/[model]/[year]`.
Admin: `/admin/**` (+ `/admin/login`). API: `/api/**`.

## File ownership
| Area | Owner |
|---|---|
| `globals.css`, root `layout.tsx`, `next.config.ts`, `package.json`, `prisma/schema.prisma`, `src/lib/{db,format,site,settings,whatsapp}.ts`, `src/lib/stores/*`, `src/services/catalog.ts`, `src/actions/storefront.ts`, `src/types/*`, `src/validations/storefront.ts`, `docs/*` | Orchestrator (request changes, don't edit) |
| `prisma/seed-data/*` | Content researcher |
| `src/components/layout/*`, `src/components/home/*`, `src/components/brand/*`, `src/components/products/product-card.tsx`, `src/components/shared/*`, `src/app/(store)/layout.tsx`, `src/app/(store)/page.tsx`, `docs/DESIGN.md` | UI/UX designer |
| All other `src/app/(store)/**` routes, `src/components/{products,cart,modifications,shop,checkout,contact}/*` (except product-card.tsx) | Frontend developer |
| `src/app/admin/**`, `src/app/api/**` (except `/api/search`), `src/components/admin/*`, `src/lib/auth/*`, `src/proxy.ts`, `src/services/admin/*`, `src/actions/admin/*`, `src/validations/admin.ts` | Backend developer |
| `src/components/ui/*` | shadcn primitives — may be restyled only by the designer |
