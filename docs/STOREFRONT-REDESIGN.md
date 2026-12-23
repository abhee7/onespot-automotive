# Storefront redesign

The storefront's design system and the record of the December 2026 redesign. For the storefront it replaces `docs/DESIGN.md`. The admin has its own theme and is not covered here.

## Design System

Direction: cinematic, minimal luxury, motorsport. Dark surfaces, large photography, quiet type, one accent colour. Tagline: "BUILT FOR RIDERS. MADE FOR THE ROAD."

The recurring mark is three slanted bars, taken from the slant of the Onespot logo. It leads every eyebrow, and `PageHeader` repeats it large and barely visible. Don't add other decorative motifs (glows, grids, blobs).

Tokens and utility classes live in `src/app/globals.css`. Shared components live in `src/components/shared`.

### Palette

| Token | Value | Tailwind | Use |
| --- | --- | --- | --- |
| ink | `#101010` | `bg-ink` | Page background |
| ink-2 | `#151515` | `bg-ink-2` | Alternating bands, header, footer, empty states |
| surface | `#1C1C1C` | `bg-surface` | Cards, form fields |
| surface-2 | `#242424` | `bg-surface-2` | Raised and hovered surfaces, secondary buttons |
| line | `#2A2A2A` | `border-line` | Hairlines, card borders |
| line-strong | `#454545` | `border-line-strong` | Form fields, chips, hovered cards |
| brand | `#FF6B24` | `bg-brand` `text-brand` | Accent |
| brand-hover | `#E95818` | `hover:bg-brand-hover` | Hovered orange fill |
| brand-soft | brand at 12% | `bg-brand-soft` | Selected chips, soft badges |
| text | `#FFFFFF` | `text-white` | Headings, key text, prices |
| text-muted | `#A3A3A3` | `text-text-muted` | Secondary text |
| success / warning / danger | `#34D399` / `#FBBF24` / `#F87171` | `text-success` … | Stock and form states only |
| plinth | `#ECECEC` | `bg-(--plinth)` | Behind cut-out product photos |

Rules:

- Orange marks what to press or what is selected: primary buttons, key links, active navigation, eyebrows, discounts. Aim for one orange button per screen. No large orange backgrounds.
- Text on orange is always dark (`text-ink`), never white. Approximate contrast: 6.7:1 on brand, 5.3:1 on brand-hover.
- `text-text-muted` passes AA on all four dark surfaces. Don't lower its opacity for text.
- Never use colour alone for a state: pair it with a word or icon.
- `line-strong` and `plinth` have no admin values. Don't use them in admin code.

### Typography

Headings: Space Grotesk (`font-heading`). Body: Inter (`font-sans`, the default). `type-*` sets the size; `display` adds the uppercase title treatment.

| Style | Classes | Size (360px to 1440px and up) | Use |
| --- | --- | --- | --- |
| Hero | `display type-hero` | 44px to 114px (max 120px) | Homepage hero only |
| H1 | `display type-h1` | 36px to 72px | Page title, one per page |
| H2 | `display type-h2` | 30px to 52px | Section title |
| H3 | `type-h3` | 20px to 24px | Block title, sentence case |
| H4 | `type-h4` | 17px | Card title |
| Lead | `type-lead text-text-muted` | 17px to 19px | Intro under an H1 |
| Body | `type-body` | 16px | Paragraphs, about 65 characters wide |
| Small | `type-small` | 14px | Supporting text |
| Label | `type-label` | 13px | Data labels, metadata |
| Eyebrow | `eyebrow` | 13px uppercase | One short line above a title |

- Minimum size is 13px, or 12px for a caption that isn't needed to buy or understand something.
- Uppercase is for `display` and `eyebrow` only. Buttons, labels, navigation and breadcrumbs are in sentence case.
- Weight 600 for headings and buttons, 500 for labels and card titles, 400 for body. No 700.
- Prices and counts use `tabular-nums`.
- `type-*` classes are not known to `cn()`. Don't combine one with a `text-*` size on the same element.

### Spacing and layout

- 4px base unit. Common gaps: 12, 16, 24, 32, 48, 64.
- Section rhythm: `section-y` (64 / 96 / 112px), or `section-y-sm` (40 / 56px) for toolbars and utility bands.
- Heading to content: `mt-10 sm:mt-14`.
- Separate sections by alternating `ink` and `ink-2`. Use a hairline (`divided`) when two neighbours share a tone.
- Vary the composition: a large photo beside text, one lead tile with smaller ones, a full-bleed band. Avoid several equal three-column rows on one page.

| Container | Max width | Use |
| --- | --- | --- |
| `container-x` | 1440px | Every page |
| `container-narrow` | 1040px | Checkout, forms, comparison |
| `container-text` | 760px | Long reading |

Side padding is 20px on phones, 32px from 640px and 48px from 1024px (`container-x`).

### Radius

| Class | Value | Use |
| --- | --- | --- |
| `rounded-lg` | 10px | Buttons, fields |
| `rounded-card` | 12px | Cards, photos |
| `rounded-panel` | 16px | Large panels, dialogs, empty states |
| `rounded-md` | 4px | Badges |
| `rounded-full` | | Chips, round icon buttons |

`rounded-xl`, `rounded-2xl` and `rounded-3xl` are small fixed values shared with the admin. Use the names above instead. `cn()` does not merge `rounded-card` or `rounded-panel` with other radius classes, so put only one on an element.

### Elevation

- `shadow-card`: cards at rest. `shadow-lift`: hovered cards, menus, dialogs.
- Borders do most of the work on a dark page. No coloured glows.
- `card-surface` combines radius, border, background and `shadow-card`. Add `card-link` when the whole card is a link.

### Buttons

`Button` from `src/components/ui/button.tsx`.

| Variant | Use |
| --- | --- |
| `brand` | The one main action: add to cart, checkout, send |
| `surface` | Secondary action on cards and panels; turns orange on hover |
| `outline-light` | Secondary action beside a brand button, on a page or a dark photo |
| `glass` | Controls on top of a photo (gallery arrows, close) |
| `outline` / `ghost` | Utility actions: filters, clear, cancel |
| `brand-link` | Inline action that must be a `<button>`; for links use `ArrowLink` |

- Sizes: `lg` (44px) by default, `xl` (56px) for hero and closing calls to action, `icon-touch` (44px) for icon buttons. Smaller sizes only inside dense desktop tables.
- `globals.css` gives storefront buttons their radius, sentence case and focus ring. Don't add `rounded-*`, `uppercase` or `tracking-*` to a `Button`; it has no effect or breaks consistency.
- Labels say what happens: "Add to cart", "Send enquiry".
- Icon-only buttons need an `aria-label`.

### Form fields

- `Input`, `Textarea` and `SelectTrigger` get the storefront look automatically: `surface` fill, `line-strong` border, 10px radius, at least 44px high (a `Textarea` keeps the height its caller sets), orange when focused, red when `aria-invalid="true"`.
- For a raw `<input>` or `<select>` use the `field` class.
- Every field has a visible `<label className="field-label">`. A placeholder is an example, never the label.
- Hints use `field-hint`, errors `field-error`, linked with `aria-describedby`. An error says how to fix the value.
- Field text stays at 16px on phones, so iOS does not zoom.

### Cards

- Product: `ProductCard`, always. Other cards: `card-surface`, plus `card-link` when clickable, with `p-6 sm:p-7`.
- One link per card: stretch it with `after:absolute after:inset-0`, and put other controls above it with `relative z-10`.
- Cards in a row share a height (`h-full`) and push their action to the bottom (`mt-auto`).

`ProductCard` shows only what the data holds:

- The original price and the percentage appear only when the original price is higher than the current one. A product with several options shows "From ₹x" without either.
- Availability comes from `stockState`, or "Supplied to order" for made-to-order ECU listings.
- `fitNote` is printed word for word. Write "Fits" or "Confirmed" only for verified fitment.
- Ratings appear only when the product has approved reviews.

### Badges and chips

- `Badge` is a status label and is not clickable. Variants: `brand` (discount), `brand-soft`, `neutral`, `success`, `warning`, `danger`.
- `Chip` is a rounded pill for categories, bikes and facets; with an `href` it is a link. For a filter `<button>`, use `chipClass({ active })` and set `aria-pressed`.

### Imagery

- Only Onespot's Cloudinary images and the Unsplash photos already in the code (`docs/image-pool.md`). Never link to supplier sites.
- Use `MediaFrame` or `next/image` with `fill` in a fixed-ratio box, always with `sizes`.
- Ratios: products `square`, category and build tiles `4/5` or `4/3`, editorial `3/2`, wide bands `21/9` (use `4/5` or `4/3` on phones).
- Product photos are mostly cut-outs on white. They sit on the light plinth with a multiply blend, which takes the glare off. Lifestyle photos use `fit="cover"` without the plinth.
- Text on a photo always gets a scrim: `scrim-bottom` for captions and tiles, `scrim-left` for text beside a subject, `scrim-page` for a full hero on phones. No coloured gradients.
- `preload` only for the main photo above the fold. In Next.js 16 `priority` is deprecated.
- Alt text describes the photo. Decorative photos use `alt=""`.

### Motion

| What | Duration | How |
| --- | --- | --- |
| Colour, border | 150–300ms | `transition-colors` |
| Arrow nudge | 300ms | `ease-out-expo`, 4px |
| Photo zoom on hover | 700ms | `ease-out-expo`, scale 1.04 |
| Scroll entrance | 600ms | `Reveal`: fade and 20px rise, once |
| First-screen entrance | 700ms | `animate-rise`, stagger with `[animation-delay:80ms]` |
| Hero photo | 1.6s | `animate-settle`, once |

- Easing is `ease-out-expo`, `cubic-bezier(0.16, 1, 0.3, 1)`.
- Animate only `transform` and `opacity`. No parallax, looping or scroll hijacking.
- Stagger at most 4 items, 50–80ms apart.
- Don't wrap first-screen content in `Reveal`: it stays hidden until the JavaScript loads.
- Reduced motion is handled globally: animations end at once and `Reveal` content is shown without moving. Any new JavaScript animation has to check it too.

### Accessibility

- One `h1` per page, headings in order, landmarks labelled.
- Touch targets are at least 44px on phones.
- Focus is a 2px orange outline. Buttons add a dark gap, so the ring also shows on orange. Never remove an outline without replacing it.
- Loading areas use the skeletons, which announce themselves once.

### Breakpoints

Tailwind defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536. Test every page at 360, 390, 430, 768, 1024, 1440 and 1920px, with no sideways scrolling.

### Primitives

All are server components except `ProductCard`, `Reveal` and `WhatsAppButton`.

| Component | File in `src/components` | When to use it |
| --- | --- | --- |
| `Section` | `shared/section.tsx` | Every page section: tone, rhythm and container |
| `Container` | `shared/section.tsx` | The page column on its own |
| `SectionHeading` | `shared/section-heading.tsx` | Eyebrow, title, text and an optional "View all" |
| `PageHeader` | `shared/page-header.tsx` | Top of every inner page, holds the `h1`; pass a photo for the tall version |
| `Breadcrumbs` | `shared/breadcrumbs.tsx` | Pages without `PageHeader`, such as a product |
| `ArrowLink` | `shared/arrow-link.tsx` | "View all" and "Learn more" links |
| `MediaFrame` | `shared/media-frame.tsx` | Any photo outside `ProductCard` |
| `ImagePlaceholder` | `shared/image-placeholder.tsx` | Missing photo inside your own positioned box |
| `FeatureTile` | `shared/feature-tile.tsx` | Services, steps, reasons, contact options |
| `Chip`, `chipClass` | `shared/chip.tsx` | Categories, facets, filter pills |
| `Badge` | `ui/badge.tsx` | Status labels |
| `ProductGrid`, `ProductCard` | `products/` | Every list of products |
| `ProductGridSkeleton`, `ProductCardSkeleton`, `PageHeaderSkeleton` | `shared/skeletons.tsx` | `loading.tsx` files and client loading states |
| `Price`, `StockBadge` | `shared/` | Any price or stock level |
| `RatingStars` | `shared/rating-stars.tsx` | Real ratings only |
| `DemoBadge` | `shared/demo-badge.tsx` | Marks sample content |
| `EmptyState` | `shared/empty-state.tsx` | Nothing to show, with one next step |
| `CatalogueEmpty` | `shared/catalogue-empty.tsx` | No published products |
| `WhatsAppButton` | `shared/whatsapp-button.tsx` | WhatsApp enquiry; becomes "Contact us" when no number is set |
| `Reveal` | `shared/reveal.tsx` | Scroll entrance below the first screen |
| `ImageReveal`, `RevealGroup`, `RevealItem` | `motion/` | Photo wipe and staggered lists below the first screen. Never nest them; in tall grids use one group per row |
| `ContactAction` | `modifications/contact-action.tsx` | One contact action: WhatsApp plus an enquiry link, or just the enquiry when no number is set |

CSS helpers: `card-surface`, `card-link`, `field`, `field-label`, `field-hint`, `field-error`, `skeleton`, `scrim-bottom`, `scrim-left`, `scrim-page`, `scrollbar-none`.

## Routes redesigned

| Route | What changed |
| --- | --- |
| `/` | Hero, category tiles, bike selector, products, performance zone, brands, modifications, reasons, reviews |
| `/shop`, `/categories`, `/categories/[slug]` | Filter rail and mobile drawer, active filters, search, sort, empty states |
| `/brands`, `/brands/[slug]` | Brands with products first, logo wall, brand headers |
| `/products/[slug]` | Gallery with sticky purchase column, stacked sections, mobile buy bar. FuelX and PowerTRONIC listings keep their own layouts |
| `/compare` | **New.** Up to three products from `?p=slug-a,slug-b`; noindex |
| `/shop-by-bike`, `/[brand]`, `/[brand]/[model]`, `/[brand]/[model]/[year]` | Bike-first journey. The model page is **new** |
| `/build-your-bike` | **New.** `?make=&model=&year=`; an estimate from listed parts, then the real cart |
| `/powertronic`, `/brands/race-dynamics/powertronic`, `/brands/race-dynamics/fuelx` | Landing and collection pages, selectors, listing rows |
| `/cart` and drawer, `/checkout`, `/wishlist` | Line items, summaries, numbered checkout panels, mobile bars |
| `/order-support`, `/contact` | Order status and problem reports; contact details, form and map |
| `/privacy`, `/shipping`, `/policies/no-returns-or-exchanges` | Contents list, readable text, consumer-rights statement at the top. Wording unchanged |
| `/about`, `/modifications`, `/modifications/[slug]`, `/our-work` | Brand story, build portfolio, photo wall |
| 404 and error pages | Shared status screen |

`/powertronic/motorcycles` is still a redirect, and `/returns` still redirects to the No Returns policy.

## Components

- **Header:** `layout/site-header`, `desktop-nav`, `nav-panels`, `nav-config`, `mobile-nav`. Menu categories come from the database.
- **Pop-up messages:** `layout/app-toaster` shows them at the top on the storefront (clear of the cart drawer and checkout bar) and bottom-right in the admin.
- **Hero height:** it subtracts the announcement bar through `[data-announcement]` (49px on phones, 37px from `sm`). Change those values if the bar's height changes.
- **Comparison:** `compare/*` and `lib/stores/compare.ts`. **Build:** `build/*` and `lib/stores/build.ts`. **Cart parts:** `cart/cart-parts.tsx`.
- **Forms:** `contact/field.tsx` holds the label, hint, error and control sizes. `contact/form-style.ts` holds panels and the error box.
- **Fitment wording:** `bike/fit.ts`, `product-detail/fitment-wording.ts` and `cart/line-fit-status.tsx`. Only a verified fitment is called a fit; everything else is "Listed for".
- **Motion:** `motion/in-view.tsx` is the only observer. Entrances are CSS, and anything that starts hidden carries `data-reveal`, so it shows without JavaScript and with reduced motion.
- **Removed:** `about/image-reveal`, `home/gallery`, `modifications/image-grid`, `powertronic/tech-art`. No component uses `framer-motion` any more; the package is still in `package.json`.

Saved in the customer's browser (localStorage): `onespot-cart`, `onespot-wishlist`, `onespot-garage` and, new, `onespot-compare` and `onespot-build` (product references only).

Product pages take their shipping and installation text from the shipping policy, by section heading. Renaming a heading in `src/content/policies.ts` removes that block from product pages.

## Backend preserved

No change to services, server actions, API routes, Prisma schema, migrations, validation, authentication, rate limits, the security headers in `src/proxy.ts`, or the admin. Prices, stock, compatibility and order creation still come from the same server code. The whole site stays `noindex`.

## Limitations

These need backend work, so there is no interface pretending to offer them:

| Feature | What it needs |
| --- | --- |
| Customer login, registration, profile, addresses, order history | Customer authentication, email verification, password reset, and orders linked to a customer |
| Order tracking beyond status | A courier integration. `/order-support` shows the real order status |
| Online payment (Razorpay) | Payment integration, webhooks and a security-header change. Orders are placed unpaid, as before |
| Accessory bundles | Bundle and bundle price models, stock rules |
| Newsletter | Storage, consent and an email service |
| Google reviews | Google Places integration |
| Terms and Conditions page | Text from the owner |
| Enquiry history | Customer accounts |

Smaller limits:

- Compare rows line up only when products use the same specification label.
- Filter counts are store-wide, so on a bike page a brand can show more products than are listed for that bike.
- Star averages include approved sample reviews.
- Wishlist "Move all to cart" skips products with options and made-to-order products, and says so: they need a choice on their own page.
- Motorcycle photos are illustrative stock pictures, and say so.
- Modifications, gallery and reviews were checked only with empty or temporary data, because no real records are published yet.
