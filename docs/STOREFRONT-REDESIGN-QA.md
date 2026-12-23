# Storefront redesign: QA report

23 December 2026, branch `feature/storefront-redesign`, tested in a Chromium browser against the local development server and the local database. The design itself is described in `STOREFRONT-REDESIGN.md`.

**Result:** every tested flow works after the fixes below. No open code problem blocks release. The main open point is the remaining supplier photos with promises printed on them.

## What was tested

| Area | Tested | Result |
| --- | --- | --- |
| Pages | 53 addresses at 360, 390, 430, 768, 1024, 1440 and 1920px, including 10 invalid ones | Pass: valid 200, invalid 404, one `h1` each, no sideways scroll |
| Links | 299 internal addresses: every menu link, a sample of product and filter links | Pass |
| Search, filters, sorting, paging, back button | Counts compared with the database, desktop and phone | Pass |
| Cart, drawer, wishlist, compare, options, quantity | Full flows | Pass after fixes |
| Garage, shop by bike, build your bike | Full flow to the cart, including a reload | Pass |
| PowerTRONIC and FuelX selectors | All 725 PowerTRONIC combinations; one FuelX motorcycle | Pass: only V4 results can be bought, the one V3 listing is enquiry only |
| Checkout | Field errors, both acknowledgements, three local test orders | Pass: totals match the database |
| Order lookup and problem report | Right and wrong details, one photo | Pass: failures reveal nothing about an order |
| Enquiry forms | Validation and submission | Pass |
| Accessibility | Keyboard, focus, contrast, 200% zoom, reduced motion, no JavaScript | Pass after fixes, except the small targets below |
| Unchanged parts | Admin look, metadata, structured data, `noindex`, services, actions, API, schema | Pass |

## Fixed during QA

| Severity | Problem | File |
| --- | --- | --- |
| High | Wishlist and Compare on product cards opened the product page instead | `components/products/product-card.tsx` |
| High | "Move all to cart" added lines the cart then removed | `components/wishlist/wishlist-view.tsx` |
| Medium | Closing a dialog lost the keyboard focus | `components/shared/use-return-focus.ts` and its users |
| Medium | Sending an order or enquiry lost the keyboard focus | `components/shared/focus-on-mount.ts` and its users |
| Low | Mobile buy bar missing after a jump down the page | `components/product-detail/buy-box.tsx` |
| Low | Skipped heading level, small touch targets, late first row on brand pages | several |
| Content | "Genuine products" on the home page had nothing to back it; reworded | `components/home/why-choose.tsx` |

## Open

**Supplier promises:** product descriptions copied from the supplier promised a lifetime warranty, free shipping or "Trusted by…" on 124 published products. With the owner's approval these phrases were removed from the live and local databases on 23 December 2026. The same day, the 124 products whose main photo had those promises printed on it were switched to a plain main photo, with the printed one moved to the end of the gallery. Still open: the printed photo is still in those galleries (and is the hover picture on cards of products with only two photos), and five products have no other photo: Header Pipe for Meteor 350 (black, polish) and Polaris for XPulse 200 (black, matte, polish).

**Low**

- `/brands/race-dynamics/powertronic` is a large page (about 1.5 MB of HTML before compression).
- The PowerTRONIC selector lists both "NS 400Z" and "NS400Z" for Bajaj (data).
- Options without their own SKU show the product's SKU.
- On `/shop-by-bike/…/[year]` at 390px the selected year can be partly cut off in its scrolling row.
- The installation form on a PowerTRONIC listing starts with "year not sure" although the listing names the year.
- Slightly under 44px on phones: header logo (40px) and part links in Build Your Bike (21px).
- Product pages have no canonical address, and the sitemap omits `/brands` and `/shop-by-bike`. Both were so before.

## Not tested

- Safari, Firefox, real phones and screen readers.
- Published customer reviews and builds (none exist), and video evidence upload.
- An order that pays the ₹149 fee, or one that contains an ECU, beyond the checkout page.
- Choosing an option with real stock (all are out of stock locally), and rate-limit blocking.

Test orders, enquiries, the report and its photo were removed afterwards.