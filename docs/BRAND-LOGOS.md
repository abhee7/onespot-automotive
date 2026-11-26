# Brand logos — sources & status

Logos for the "Brands we deal in" section live in `public/images/brands/` and are linked to `Brand.logoUrl`.
All files below were downloaded from each brand's **own official website** (with approval, 26 Nov 2026), converted to
PNG without redrawing or recolouring, and trimmed of empty border only. Brand logos are trademarks of their owners and
are shown because Onespot deals in these brands — confirm usage rights with each supplier/distributor before launch.

No reference screenshot was available (`public/images/brands-reference.png` did not exist), so names follow the list
supplied by the owner and could not be cross-checked against the screenshot.

## ✅ In place (12)

| Brand | File | Source (official site) | Size | Note |
|---|---|---|---|---|
| Raida | raida.png | raidagears.com | 678×250 | colour logo |
| Viaterra | viaterra.png | viaterragear.com (SVG master) | 800×104 | |
| Axor | axor.png | axorhelmets.com (`Axor_Logo_New…png`) | 493×66 | header file was only the "X" mark; used full wordmark |
| MT Helmets | mt-helmets.png | mthelmets.com (`logo_footer.png`) | 800×260 | header file was an "FIM homologated" badge, not the logo |
| LS2 | ls2.png | ls2helmets.com | 308×169 | **low-res** — request a larger file |
| Sena | sena.png | sena.com (SVG master) | 790×132 | |
| Carbonado | carbonado.png | mycarbonado.com | 724×66 | |
| Mad Dog | mad-dog.png | maddog.co.in | 600×77 | |
| Moto Torque | moto-torque.png | mototorque.in (og:image) | 494×270 | header logo is white-only |
| BluArmor | bluarmor.png | thebluarmor.com ("Logo on white HD") | 708×150 | |
| Guardian Gears | guardian-gears.png | guardiangears.in | 345×195 | **JPG on black plate, low-res** — request transparent PNG/SVG |
| Red Rooster Performance | red-rooster-performance.png | redroosterperformance.com | 775×432 | cropped logo block from official banner — request a standalone logo |

## ⚠️ Need a file from Onespot / the brand (11)

| Brand | Why |
|---|---|
| Tarmac | No official website found (tarmac.co.in is a placeholder) |
| Moto Arch | No trace of an official site under this exact name — please confirm spelling |
| Flash X | Product line of Race Dynamics Essentials (flashx.in → rdessentials.com); no standalone logo file |
| HJG | Only a cropped square icon on liuhjg.com ("LIU HJG"); confirm this is the right brand |
| SMK | smkhelmets.eu header file labelled "SMK Logo" is actually a Studds logo — needs confirmation |
| Rynox | Official header logo is white (invisible on white) — need dark/colour version |
| Solace | Official logos are white/light (solacegears.com) — need dark/colour version |
| Mad Over Bikes | Official logo is white — need dark/colour version |
| Korda | Official logo (kordamoto.com) is white-only — need dark/colour version |
| Motul | Logo is inline SVG on motul.com (no file) — use Motul's media kit or distributor artwork |
| Zana | zanamotorcycles.com only exposes a tiny icon — need the wordmark |

## Adding or replacing a logo
- **Admin → Brands → Edit → Logo → Upload** (PNG/WEBP/JPG/AVIF ≤ 5 MB), or
- drop `public/images/brands/<slug>.png` and run `npm run db:sync-brands` (non-destructive; never overwrites admin uploads).

Brands without a logo stay in the database and on `/brands/[slug]`, but are hidden from the logo wall (no text fallbacks, no broken images).
