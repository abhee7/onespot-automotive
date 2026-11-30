# Admin Guide — Onespot Automotive

Sign in at `/admin/login`. **Admin** = everything; **Staff** = everything except Settings and source authorisation.

## Daily workflow: from supplier catalogue to a published product

### 1. Catalogue import (`Admin → Catalogue import`)
- **Source card** — Red Rooster Performance, staged count, last batch, and the recorded content authorisation
  (images/descriptions). Only Admins can edit authorisation; every change is logged.
- **Sync from extract** — reads `data/red-rooster-products.json` into the staging list. Safe to repeat; it never
  overwrites products you have edited (changes appear as *conflicts* instead).
  To refresh the extract itself, a developer runs `npx tsx scripts/red-rooster/extract.ts` (polite, robots-compliant).
- **Tabs** — Discovered · Extracted · Needs review · Image permission pending · Ready to import · Imported ·
  Published · Failed · Duplicates · (More → Archived). Search by title/handle/SKU, filter by review flag.
- **Preview** (click a row) — source data on the left (description, specs, variants with *source* prices,
  images), the Onespot preview on the right (category, brand, SKU, matched motorcycles with evidence), plus
  duplicate and conflict panels.
- **Bulk actions** — Import selected / Import all ready (creates **drafts** — nothing goes live), Publish /
  Unpublish / Archive (imported rows), *Upload authorised images* (needs Cloudinary).
- **Export** — CSV/JSON of the current tab, or *Products export* (source vs Onespot pricing).
- **Batches / Activity log** — every sync, import, upload and publish with counts, errors and who ran it.

### 2. Review the product (`Admin → Products`, filter *Needs review* or *Draft*)
Open a product and work through the panels:
1. **Details** — confirm name, category (watch `category_guess`), description. Products flagged
   `description_has_claims` contain performance/legal wording (HP, dB, "legal") — keep only claims you can stand behind.
2. **Pricing** — enter the **Onespot selling price** (and MRP if you show a discount). *Use source price as starting
   point* copies the supplier's published price as a suggestion only. Optional: purchase cost (only if supplied by
   the supplier), GST % (only if verified). Switch on **Price approved**. Every change is recorded in *Price history*.
   **Bulk option (Admin only):** in *Products* or *Catalogue import*, select products → **Approve source price**. It
   sets each variant's Onespot price to the supplier's published price, MRP to the supplier's compare-at price when
   higher, and marks the price approved. It skips products that are already approved or where you set a price
   yourself (listed with the reason), refuses products where an active variant has no source price, and logs every
   change with the note *"Bulk: approved source price as Onespot price"*. Approving a price does not publish anything.
3. **Variants** — finishes/fitment options from the source. Set each variant's price/stock, deactivate any you don't
   sell. Source variants can be deactivated but not deleted.
4. **Images** — badges show the rights state. *Upload authorised images to Cloudinary* copies the supplier photos
   you are licensed to use; or upload your own photos. Only **Uploaded** images appear on the website.
5. **Compatibility** — imported fitment is **Unverified** with the source text as evidence. Switch **Verified** only
   after physically confirming fitment. Add/remove motorcycles as needed.
6. **Publish** — the checklist must be all green (approved price > 0, at least one uploaded image, description,
   category). Then *Publish*. *Unpublish* removes it from the site instantly; *Archive* retires it.

### 3. Motorcycles (`Admin → Motorcycles`)
Models created by the importer are **inactive** with an amber *Needs review — confirm production years* pill. Set
the correct years, then activate — only active models appear in Shop by Bike.

## Other modules
Overview (KPIs incl. *Awaiting review*, *Published products*, *Ready to import*; live auto-refresh) · Orders (status,
cancel → restock) · Customers · Enquiries · Inventory (adjust stock, logs) · Categories · Brands (logo wall order) ·
Modifications (build portfolio) · Reviews · Media library · Settings (business info, WhatsApp, announcement bar,
shipping rules; Admin only).

## Rules of thumb
- Never publish a price you haven't approved; the website only ever shows Onespot prices.
- Never mark fitment *Verified* without checking it on the bike.
- Supplier descriptions/photos are used under the authorisation recorded on the source card — keep the written
  permission on file. The website must not claim Onespot is an official dealer unless that is confirmed in writing.
- The checkout is still **demo** (no payments) until Razorpay is integrated — see `docs/PRODUCTION_DEPLOYMENT.md`.
