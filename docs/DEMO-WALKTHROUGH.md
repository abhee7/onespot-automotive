# Onespot Automotive — Owner Demo Walkthrough (≈12 minutes)

**Before the meeting**
1. `npm run db:seed` (fresh demo data), then `npm run dev` (or open the Vercel URL).
2. Open two tabs: the storefront `/` and `/admin/login`.
3. Optional: in **Admin → Settings** enter the real WhatsApp number so the enquiry buttons open a chat with the shop.

> Framing line: *"Everything you see is working software. Products, prices, brands and reviews are sample data — we
> replace them with yours. Nothing on the site claims a partnership, certification or review you haven't given us."*

---

## Part 1 — The customer experience (6 min)

| # | Where | What to show | Talking point |
|---|---|---|---|
| 1 | `/` hero | Scroll slowly from the hero | "First impression of an international accessories brand: cinematic, dark, confident." |
| 2 | Categories mosaic | Hover a tile → open **Crash Guards & Protection** | "All 10 of your categories, each with its own landing page." |
| 2b | **Shop by Bike** (below hero) | Royal Enfield → Continental GT 650 → 2024 → **Find accessories**; switch the year chip; show *Saved in garage* and the **Garage** button in the header | "A rider picks their bike once — the site only shows parts with a recorded fitment for that model year. Try Interceptor 650 2019 vs 2024: the touring rack only appears for 2023–24." |
| 3 | Header search | Press **Ctrl/⌘ K**, type *exhaust* | "Instant search across name, brand, category and SKU." |
| 4 | `/shop` | Filter by brand, price, *In stock*, then **Fits my bike → KTM → 390 Duke**; change sort | "Riders shop by bike. Filters are in the URL, so you can share a filtered link on WhatsApp." |
| 5 | Mobile (DevTools / phone) | Open **Filters** drawer and the menu | "Most of your customers will be on phones." |
| 6 | Product page | Gallery, discount, stock, specs, **Compatible with** tab + **Check fitment** (green "Fits your bike" banner when the garage bike matches) | "Brand → Model → Year fitment. Marked *sample* until you tick Verified in admin — we never claim a fit we can't back up." |
| 7 | Product page | **WhatsApp enquiry** | "Opens WhatsApp with product name, price and link pre-filled. Every tap is logged as an enquiry in admin." |
| 8 | Add to cart → drawer | Change quantity, see free-shipping progress | "Cart remembers itself between visits." |
| 9 | `/checkout` | Fill the form (use any test name, `test@example.com`, `98765 43210`, PIN `411001`) → **Place demo order** | "Clear DEMO MODE notice — no payment taken. Prices and stock are re-checked on the server, so nobody can tamper with a price." |
| 10 | `/modifications` → a build | Gallery, parts used (each links to the shop), "Plan a similar build" | "Your workshop work becomes a sales tool." |
| 11 | `/contact` | Submit an enquiry | "Goes straight into the admin inbox." |

> **Side-by-side tip:** keep the admin **Overview** (or **Orders / Enquiries**) open next to the storefront. Those pages
> show a green **Live** pill and refresh every 10 s, so an order or contact message placed on the storefront appears on
> its own with a "New order received" / "New enquiry received" toast — no need to press F5. Use the pill's pause button
> if you want the screen to stay still while you talk.

## Part 2 — Running the business (5 min)

Sign in at `/admin/login` with the demo admin account (see README).

| # | Module | What to show |
|---|---|---|
| 1 | **Overview** | KPIs, demo revenue, sales chart (30/90 days), the order you just placed at the top of *Recent orders*, low-stock list |
| 2 | **Orders** | Open the new order → change status to *Confirmed* → *Shipped*. Mention cancel = automatic restock |
| 3 | **Enquiries** | The contact message and WhatsApp tap you just made → set *In progress*, add a note |
| 4 | **Products** | Edit a product: change price + compare-at price (discount % updates), stock, upload an image; in **Compatible motorcycles** pick models (grouped by brand, "Add all Royal Enfield models"), set year range, tick **Verified** → the product appears on that bike's Shop by Bike page |
| 4b | **Motorcycles** | Add a model (e.g. a new launch) with production years → it appears in the storefront selector immediately; *Compatible products* count links to the filtered product list |
| 5 | **Inventory** | Low-stock filter, *Adjust stock* (+10 restock), inventory log entry with who/when |
| 6 | **Customers** | Customer profile with order history |
| 7 | **Modifications / Reviews / Media** | Add a build, approve/hide a review, media library upload |
| 8 | **Settings** | Business info, WhatsApp number, social links, announcement bar, shipping rules → change the announcement and refresh the storefront |
| 9 | Roles | Log in as *staff* — Settings is hidden and blocked server-side |

## Part 3 — Close (1 min)

**What we need from you to go live**
- Logo files, real product list (names, prices, stock, photos), brands you actually carry
- Phone / WhatsApp / email / address / hours / Instagram
- Photos of real builds from the workshop, genuine customer reviews (with permission)
- Payment gateway choice (Razorpay recommended for India) and delivery/shipping rules
- Domain name

**Likely questions**
- *Can I update products myself?* Yes — everything shown in Admin, no developer needed.
- *Does it take payments?* Not yet; the demo deliberately doesn't. Razorpay/UPI integration is the next phase.
- *Will it work on phones?* Fully responsive — show it on your phone.
- *Can customers order on WhatsApp instead?* Yes — every product has a WhatsApp enquiry button, and enquiries are tracked.
