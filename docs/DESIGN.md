# Onespot Automotive — Design Guidelines

Direction: dark, editorial, cinematic. Bold uppercase display type, hairline borders, one orange accent. Reference: Rizoma, Akrapovič, Triumph accessories.

## Colour (tokens only)
- `bg-ink` #111 page · `bg-surface` #1B1B1B panels · `border-line` #303030 hairlines
- `text-brand` / `bg-brand` #FF6B24 — accent only: CTAs, eyebrow tick, active nav underline, discount tag, one word per headline ("." / "?")
- `text-text-muted` #A1A1AA secondary copy. Never use pure grey blocks or gradients other than black scrims.

## Type
- Headings `font-heading` (Space Grotesk), body Inter.
- `.display` = uppercase, bold, leading .95, tracking -0.03em. Hero: `clamp(3.25rem, 11vw, 9.5rem)`. Section titles: `text-4xl sm:text-5xl lg:text-6xl`. CTA band: up to `text-8xl`.
- `.eyebrow` above every section title. Labels/buttons: 11–12px, uppercase, tracking .12–.2em, semibold.
- Body 14–16px, muted, max 60ch. Prices use `tabular-nums`.

## Spacing and layout
- 8px rhythm. Sections `py-20 sm:py-28`; heading to content `mt-12`. Container `.container-x` (max 1440).
- Alternate section backgrounds (`ink` / `surface/40`) separated by `border-t border-line`.
- Mix scale: one large tile + small tiles (categories), lead + strip (modifications). Avoid uniform grids on the homepage.
- Radius: `rounded-sm` (badges, tiles) / `rounded-md` (cards, buttons). Nothing rounder, no shadows — use borders.

## Components
- Button (`ui/button`): `variant="brand"` (orange, primary), `"outline-light"` (on photography), `"outline"` / `"ghost"` (utility). Sizes `lg` (44px), `xl` (56px, hero/CTA bands). One brand button per view area.
- `SectionHeading`, `PageHeader` (inner hero band), `Breadcrumbs`, `EmptyState`, `Price`, `RatingStars`, `StockBadge`, `DemoBadge`, `WhatsAppButton` live in `components/shared`.
- `ProductCard`: 4:5 image, crossfade to second image on hover, category + brand eyebrow, rating, price, wishlist heart, add-to-cart revealed on hover (always visible below `md`). Whole card is clickable via the title link's stretched `::after`; buttons sit above it (`z-10`).
- Header: transparent over the homepage hero (negative bottom margin), solid `ink/90` + blur after 40px scroll and on all other pages.
- Cart drawer and search dialog: Radix sheet/dialog, `ink` backgrounds with `line` borders, `bg-black/70` overlay.

## Motion
- Framer-motion via `Reveal` only: fade + 24px rise, 600ms, `cubic-bezier(.16,1,.3,1)`, once per element. Reduced motion renders static.
- Hover: image scale 1.03–1.05 (700ms), arrow nudge 2px, underline sweep via `scaleX`. Colour transitions 200–300ms.
- No parallax, no looping animation except the muted scroll cue (`motion-safe`).

## Imagery
- Only ids from `docs/image-pool.md`. Always `next/image` with `sizes`; decorative images `alt=""`.
- Photos are darkened with a flat `ink/45` scrim plus a bottom gradient — never coloured gradients.
- Hero photo: `photo-1552306062-29a5560e1c31`.

## Demo honesty
- Sample products/builds/reviews/brands carry a "Sample" label; brand strip states "not verified partnerships".
- Contact details read "To be confirmed" unless set in settings. Social links render only with a URL; otherwise "coming soon" text. No `href="#"`.

## Accessibility
- One `h1` per page; landmarks (`header`, `nav` with aria-label, `main#main`, `footer`); skip link in store layout.
- Icon buttons need `aria-label`. Focus ring is global (2px orange). Muted text on `ink` meets AA at 14px+.
- Interactive elements: `<button>` for actions, `<Link>` for navigation.

## Do / Don't
- Do use uppercase display for titles and sentence-case for body. Do keep orange rare.
- Don't use emojis, stock icons-in-circles, rounded-xl cards, drop shadows, or more than one accent colour.
- Don't invent business facts (phone, address, partnerships, reviews).
