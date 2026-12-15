# PowerTRONIC and FuelX: audit report

Written 2026-12-15, before any application code was changed. Branch `feature/fuelx-ecu-fuel-management`, created from `main` at f2d7297.

Sources: five audits (architecture, PowerTRONIC, FuelX research, admin, QA and security), plus a full extraction of the official store. Nothing on the live site or its database was touched.

## Summary

- The PowerTRONIC system is sound and is kept. Its 173 motorcycle records, price-list provenance and history stay exactly as they are.
- FuelX does not exist in the project yet. It can be added to the same fitment model, kept apart by a product-line field.
- The Red Rooster pipeline is reused, not copied. It is tied to one supplier today and needs to handle several.
- Several existing faults would also affect FuelX and are fixed first. The most serious: an unverified listing can be published through the general Products page.

## Official catalogue, extracted 2026-12-15

645 products from powertronicecu.com, read through its public store catalogue in 15 requests. Full list: `data/race-dynamics-products.csv`.

| Family | Products | Official price (INR) |
|---|---|---|
| PowerTRONIC ECU (V4 kits) | 212 | 21,500 / 25,500 / 46,500, one at 32,990 |
| FuelX Lite | 204 | 7,490 to 8,990 |
| FuelX Pro+ | 225 | 13,490 to 34,990 |
| FuelX Pro (without the plus) | 0 | not sold on the official store |
| Map switch | 1 | 1,999 |
| Quickshifter | 1 | 13,000 |
| T-shirts | 2 | not imported as performance parts |

- Every motorcycle title gave a manufacturer, model and year range. Sensor count, emission standard and market ("Two O2 Sensor", "Euro 5+", "India Spec Only") are kept as a separate field.
- The store's default currency is US dollars. The import uses its own INR option; a dollar figure read as rupees would have priced a FuelX Lite at 235 rupees.
- 74 distinct photos are reused 2,340 times, so each photo is uploaded once.

### PowerTRONIC: official store against the 173 existing records

| Result | Official kits |
|---|---|
| Already the official page of an existing record | 137 |
| Cited as evidence by an existing record | 20 |
| Not represented yet | 55 |

19 of the 173 records have no official product page. They stay as they are, with their current status.

## What works

- V3 and V4 are separate, and V4 is never inferred from V3.
- The printed price list is preserved word for word on all 173 records. MRP and Onespot price are separate fields.
- Duplicates are flagged and never merged. Imports run twice change nothing.
- The Red Rooster pipeline has staging, review flags, duplicate checks, image permission, drafts, batches and logs.
- Cloudinary holds 541 product images. No secret is in the repository history or in browser code.
- Every admin action checks the user's role in the database.
- Checkout prices orders from the database and rolls back fully when an item sells out.

## What is incomplete

- FuelX: no data, admin screens or storefront.
- Categories cannot have a parent.
- The catalogue pipeline and its admin page handle one supplier.
- Evidence is a list of links. A calibration map looks the same as an installation manual.
- Images do not record file format, size or a content hash, so duplicate uploads cannot be detected reliably.

## Faults that affect this work

| # | Fault | Decision |
|---|---|---|
| 1 | The general Publish button skips the fitment, generation and duplicate checks. Staff can use it. | Fix first |
| 2 | Staff can set a listing's price on the general product page, although listing prices are for administrators | Fix first |
| 3 | Deleting the PowerTRONIC family product would erase all 173 records and their history | Fix first |
| 4 | Bulk "approve source price" would turn the reference MRP into the selling price | Fix first |
| 5 | After an admin corrects a record's name, the next import adds the old one again | Fix |
| 6 | Setting a price freezes the listing title, so a V4 title can outlive a correction to V3 | Fix |
| 7 | Importing a record as discontinued leaves its listing on sale | Fix |
| 8 | "2016–2021 & 2023" is offered for 2022 in Shop by Bike | Fix |
| 9 | `scripts/catalogue-sync.ts` does not refuse a remote database | Fix |
| 10 | Any official link counts as proof, even the homepage | Fix with the evidence model |
| 11 | All 4 "V3 verified" records rest on calibration maps alone | Return to "needs confirmation", with history |
| 12 | 15 records show "compatible" for years that are marked unconfirmed | Show "needs confirmation" |

Found, but outside this task and not changed here: cancelling one order twice at the same moment returns its stock twice, and saving a product form that was opened earlier overwrites newer stock.

## Design decisions

| Question | Decision | Reason |
|---|---|---|
| FuelX data model | Extend `PerformanceFitment` with `productLine` | A second model would duplicate about 3,000 lines and the audit trail |
| FuelX families | One host product each for Lite, Pro and Pro+ | The same bike can exist in each family without clashing |
| FuelX listings | One draft per official product | Prices differ by motorcycle. The admin audit preferred three products unless prices differ, and they do |
| V3/V4 on FuelX | Never shown and never required | They do not apply to FuelX |
| Evidence | New table: installation manual, product page, calibration map, manufacturer confirmation, owner PDF, unverified | A map alone never proves compatibility |
| Category | `parentId`, two levels. "ECU & Fuel Management" under Performance Accessories | No eleventh main category. Created inactive until the new code is live |
| Supplier pipeline | Source registry, Red Rooster as the default | Existing behaviour is unchanged |
| Existing listings | Linked to official records before any import | Otherwise a second copy of each would be created |
| Official price on existing records | Stored beside the PDF MRP | The PDF price is never replaced |

## What must not change

- Printed PDF text, reference MRPs, references, SKUs and web addresses of the 173 records.
- The existing PowerTRONIC photos and their addresses. The live site uses them.
- Checkout, stock and visibility rules.
- Red Rooster data, its extractor and its import results.
- Existing migrations.

## Migration risks

1. The database migrates before the new code is live. Migrations therefore only add structure; the new category starts inactive.
2. If Vercel previews share the live database, pushing this branch could migrate it. The Git integration is not connected, so pushes do not build today. Check before connecting it.
3. Moving 176 drafts to the new category is a data change. Back up first; the step can be run again safely.
4. One foreign key changes from "delete with the product" to "refuse". No data changes.

## Files to be changed

**New**
- `prisma/migrations/*_ecu_fuel_management`
- `src/lib/ecu/*`: title parser, product families, evidence rules
- `src/services/admin/catalogue/sources.ts`, `ecu-import.ts`
- `scripts/race-dynamics/*`: extraction, linking, import, image upload
- `src/app/(store)/brands/race-dynamics/fuelx/*`, `src/components/fuelx/*`
- `src/app/admin/(panel)/fuelx/*`
- Tests for parsing, product-line separation, evidence, categories and linking

**Changed**
- `prisma/schema.prisma`
- Pipeline: `types`, `source`, `sync`, `import`, `normalise`, `images`, `queries`, `review`, `publish`, `export` in `src/services/admin/catalogue/`
- PowerTRONIC: `src/services/admin/powertronic*.ts`, `src/lib/powertronic/constants.ts`
- Categories: `src/services/catalog.ts`, `src/services/admin/taxonomy.ts`, their admin screens, and the shop, category, footer, home and sitemap pages
- Admin actions for products, catalogue and categories; admin navigation
- `scripts/catalogue-sync.ts`

## Decisions for the owner

1. **FuelX photos:** the confirmation given on 2026-12-08 covered PowerTRONIC images. FuelX photos are recorded as awaiting permission and are not uploaded until you confirm they are covered too.
2. **Race Dynamics descriptions:** only images were confirmed. The manufacturer's texts are kept as source data; listings use our own factual wording.
3. **V4 by product page:** 30 records are V4 on the strength of the official product page, without a manual. They are kept as V4, because the page sells that kit for that motorcycle.

## Backup

- Local: `backups/local-before-fuelx-20261215-133713.dump` (not in Git).
- Restore: `pg_restore --clean --if-exists --no-owner -d <database> <file>`.
- Live: take a fresh `pg_dump -Fc` of the direct (unpooled) connection immediately before any deployment.

## Added after the FuelX research

- **FuelX Pro:** named in older official manuals for 33 motorcycles, but no longer sold. It is a separate, older unit and is not treated as FuelX Pro+.
- **Manuals:** 162 links to official installation manuals match records from the store. 37 more motorcycles appear in manuals only; their records are hidden.
- **Map switch:** the official name is "PowerTRONIC Handlebar Map Switch". The site has no product called "Dual Map Switch".
- **Photos and text:** the site says its material is copyright-protected and gives no permission to reuse it, so written permission is needed.
- **Prices:** the store does not say whether its prices are MRP or include GST. They are kept as reference only.

The outcome of the work is in [POWERTRONIC-FUELX-REPORT.md](POWERTRONIC-FUELX-REPORT.md).
