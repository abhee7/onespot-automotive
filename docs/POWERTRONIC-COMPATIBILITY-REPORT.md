# Race Dynamics PowerTRONIC — compatibility feature report

Prepared 2026-12-08. Every number here was read from the data files in `data/` and from the **local** database
(`localhost:5432/onespot`, read-only queries). Nothing here describes production.

---

## 1. Summary

**What was built**

- **A database model for compatibility records.** `PerformanceFitment` stores one row per motorcycle model and year range. Every change to a row is written to a `PerformanceFitmentChange` row.
- **A source dataset.** It was built from the owner's Race Dynamics *POWERTRONIC Pricelist 2026* PDF: 173 motorcycle rows and 2 accessories. It was then checked against the official Race Dynamics / PowerTRONIC store.
- **Storefront pages:**
  - `/powertronic` has the overview, the manufacturer → model → year selector, the accessories, an installation enquiry form, the FAQs and official links.
  - `/powertronic/motorcycles` is the full list.
  - A PowerTRONIC card appears on Shop by Bike year pages.
  - A PowerTRONIC block appears on the Race Dynamics brand page.
  - Both pages are in the sitemap and there is a footer link.
- **Admin screens (Catalogue → PowerTRONIC).** Admins can see records, KPIs and filters, edit records, use bulk actions, import and export CSV, and see manufacturers and import or change history.
- **A CLI for the import and the official-verification step.** It is covered by tests in `tests/powertronic.test.ts`.

**What is NOT done**

| Item | State |
|---|---|
| Deployment | Not deployed. |
| Production migration `20261208120000_performance_fitment` | Not applied to production. It is applied only locally (finished 2026-12-08 01:51 IST). |
| Onespot selling prices | None set or approved. All 173 records and both accessories show **"Price on request"**. |
| Category "Performance Electronics" | Created **inactive**, so it is hidden from the storefront navigation. |
| Products (ECU, Map Switch, Quickshifter) | All **DRAFT**, price ₹0, not approved. |
| Official Race Dynamics images | None used. `src/content/powertronic.ts` has `images: []` until the owner has written authorisation. |
| 38 records | Still **Needs verification**: a human decision is required (section 5). |

> After deployment, `/powertronic` and `/powertronic/motorcycles` are **public even though the products are DRAFT**. They show compatibility status and "Price on request" only, and they never offer an add-to-cart.

---

## 2. Required totals

| Total | Value | How it was counted |
|---|---:|---|
| Manufacturers | **20** | `counts.manufacturers` in `powertronic-compatibility.json`; DB: distinct `manufacturerId` in `PerformanceFitment` = 20 |
| Distinct models | **135** | `counts.distinctModels`; DB: distinct model name (case-insensitive) per manufacturer, summed = 135 |
| Model/year records | **173** | JSON `records` = CSV rows = DB rows = 173 |
| Accessories | **2** | Map Switch (reference MRP ₹1,999) and Quickshifter (reference MRP ₹13,000). In the DB they are the products `RD-PT-MAP-SWITCH` and `RD-PT-QUICKSHIFTER` |
| Records extracted | **173** (+2 accessories) | Table rows in `data/powertronic-source-document.md`. The build script parsed all of them |
| Officially verified | **135** | DB `status = OFFICIALLY_VERIFIED` (all have `sourceType = OFFICIAL_WEBSITE` and an official URL) |
| Requiring verification | **38** | DB `status = NEEDS_VERIFICATION` (= 21 `official_model_only` + 17 `not_found`). No other statuses are in use |
| Duplicate candidates | **3 pairs / 6 records** | `counts.duplicateCandidatePairs` / `recordsInDuplicateCandidates`. Recomputed in the DB (same manufacturer + model, overlapping years) = the same 3 pairs |
| Prices awaiting confirmation (a): reference MRP not confirmed | **39** | DB: `referenceMrp` set and `mrpConfirmedAt` empty. That is the 38 unverified records plus PT-018 BSA Goldstar, where the PDF and store prices differ. 134 MRPs are confirmed |
| Prices awaiting confirmation (b): no approved Onespot price | **173 of 173** (+ both accessories) | DB: `priceApproved = false` or `onespotPrice` empty. No record has any Onespot price yet (0 set, 0 approved) |
| Failed imports | **0** | `counts.failed = 0`. All 5 local `POWERTRONIC_IMPORT` batches show 0 failed. A dry run today showed 173 unchanged and 0 failed for both the import and the official step |
| Records linked to Shop by Bike motorcycles | **64** (to 41 motorcycles) | DB `motorcycleId` set = 64 = entries in `powertronic-motorcycle-links.json`. **Only 44 records (26 motorcycles) link to an active motorcycle** and can show the Shop by Bike card |
| Manufacturers created vs reused | **8 created / 12 reused** | Import log `MANUFACTURER_CREATE` (see the list below) |

- **Created:** Aprilia, Benelli, BSA, Harley-Davidson, Husqvarna, Mahindra, Moto Morini, Piaggio.
- **Reused:** Bajaj, BMW (reused as the existing "BMW Motorrad", `bmw-motorrad`), Hero, Honda, Kawasaki, KTM, Royal Enfield, Suzuki, Triumph, TVS, Yamaha, Yezdi.

> Admin KPI note: the admin card "Prices awaiting approval" counts records that have a price set but not approved, so it currently shows **0**. To find the 173 records with no price, use the filter *Price → No Onespot price*.

---

## 3. Data provenance

| Step | What happened |
|---|---|
| 1. Owner PDF | Race Dynamics "POWERTRONIC Pricelist 2026". It has 6 pages (a cover and 5 table pages). It is the **source of record**. |
| 2. Transcription | The owner transcribed the PDF into the original request. The first local imports carried the source ref "reference images (6)". |
| 3. Corrections (2026-12-08) | Every row was checked against the PDF: 168 matched and 4 were transcription errors (listed below). The 4 were fixed in the source document, the verification JSON and the local DB. The DB has 14 change-history rows noted "Corrected against Race Dynamics POWERTRONIC Pricelist 2026". |
| 4. Dataset | `npx tsx scripts/powertronic/build-dataset.ts` wrote `powertronic-compatibility.json`, `powertronic-compatibility.csv` and `powertronic-accessories.csv` (`generatedAt` 2026-12-07T20:40:20Z). All records start as `NEEDS_VERIFICATION` / `SOURCE_DOCUMENT`. |
| 5. Import | `scripts/powertronic/import.ts` created the catalogue rows (brand Race Dynamics, inactive category, 3 DRAFT products) and the 173 records. A re-import then updated `sourceRef` on all 173 rows to the PDF reference. |
| 6. Official check | `--apply-official data/powertronic-official-verification.json` (results below). |

**The 4 transcription errors (step 3)**

- Kawasaki Z800 2013–2016, Z900 2018–2019 and ZX25R 2020–2021: ₹25,500 → ₹46,500.
- Yamaha R15 V2 (first row): 2011–2014 → 2011–2013.

The PDF prints "Street Tripple RS 765". The correct spelling "Street Triple RS 765" is kept.

**Official web check**

- **When:** 2026-12-07T20:30:59Z UTC, which is 2026-12-08 02:00 IST.
- **What was read:**
  - racedynamics.com: robots.txt, the sitemaps and the PowerTRONIC overview page.
  - powertronicecu.com: robots.txt, the sitemaps, and the public store catalogue ("PowerTRONIC V4": 212 bike kits and 2 accessories, in INR).
  - 4 kit pages and both accessory pages, opened as spot checks.
  - The FAQ, warranty, return, shipping, maps and manuals pages.
  - Nothing was downloaded and no third-party sellers were used.

| Result (after PDF correction) | Rows |
|---|---:|
| official_match → set to Officially verified | 135 |
| official_model_only → stays Needs verification | 21 |
| not_found → stays Needs verification | 17 |
| contradicted | 0 |
| **Total** | **173** |

**Remaining price difference:** PT-018 **BSA Goldstar 2024**. The PDF says **₹25,500** and the official store says **₹21,500** for "GOLD STAR 650 INDIA SPEC ONLY". The row is verified, but its MRP is not confirmed, so customers do not see an MRP.

**Accessories:** the PDF reference MRPs are Map Switch ₹1,999 and Quickshifter ₹13,000, and the official store shows the same INR prices. They are stored as `sourcePrice` on the DRAFT products. The official site does not label its prices as MRP or say whether GST is included.

---

## 4. Per-manufacturer (local DB)

| Manufacturer (DB name) | Records | Distinct models | Officially verified | Needs verification | Linked to Shop by Bike |
|---|---:|---:|---:|---:|---:|
| Aprilia | 2 | 2 | 0 | 2 | 0 |
| Bajaj | 7 | 6 | 7 | 0 | 3 |
| Benelli | 7 | 7 | 5 | 2 | 0 |
| BMW Motorrad | 1 | 1 | 1 | 0 | 0 |
| BSA | 1 | 1 | 1 | 0 | 0 |
| Harley-Davidson | 1 | 1 | 0 | 1 | 0 |
| Hero | 3 | 3 | 2 | 1 | 3 |
| Honda | 16 | 13 | 13 | 3 | 4 |
| Husqvarna | 3 | 3 | 3 | 0 | 0 |
| Kawasaki | 27 | 19 | 20 | 7 | 4 |
| KTM | 33 | 19 | 27 | 6 | 16 |
| Mahindra | 1 | 1 | 1 | 0 | 0 |
| Moto Morini | 2 | 2 | 2 | 0 | 0 |
| Piaggio | 1 | 1 | 0 | 1 | 0 |
| Royal Enfield | 26 | 22 | 23 | 3 | 25 |
| Suzuki | 10 | 7 | 7 | 3 | 1 |
| Triumph | 5 | 5 | 1 | 4 | 3 |
| TVS | 5 | 5 | 3 | 2 | 2 |
| Yamaha | 20 | 15 | 19 | 1 | 2 |
| Yezdi | 2 | 2 | 0 | 2 | 1 |
| **Total** | **173** | **135** | **135** | **38** | **64** |

---

## 5. Records needing a human decision

### 5a. The 38 "Needs verification" records

**Model listed officially, but the year, variant or kit is unclear (`official_model_only`, 21 records)**

| Ref | Manufacturer | Model | Years | Why |
|---|---|---|---|---|
| PT-014 | Benelli | TRK 502 | 2021–2022 & 2024 | The official kits name the TRK 502**X** only. |
| PT-015 | Benelli | Leoncino | 2023 | The official kit is "Leoncino 500". Confirm the displacement. |
| PT-019 | Harley-Davidson | 440X | 2024 | The official title says X440 (2023) but the URL says 2024, so the year is unclear. |
| PT-020 | Hero | Xpulse 200 2V | 2019–2021 | 2019 is under a separate "Xpulse 200 Fi (2019-2020)" kit. The row spans two kits. |
| PT-025 | Honda | CBR 150R | 2002–2017 | The official product covers 2012–2017 only. |
| PT-027 | Honda | CBR 600 | 2007–2012 | The official kit is "CBR 600R". The row does not say which variant. |
| PT-038 | Honda | CB H'Ness | 2020–2021 | The official titles say 2020 and 2023. 2021 is not stated. |
| PT-049 | Kawasaki | Ninja 650R | 2006–2011 | Only "EX 650R (2006-2011)" is listed. The site does not say it is the Ninja 650R. |
| PT-064 | Kawasaki | ZX 6R | 2006–2007 | The row straddles two kits (2005-2006 and 2007-2008). |
| PT-065 | Kawasaki | Ninja 1000 | 2019–2020 | The official kits cover up to 2019. 2020 is not stated. |
| PT-090 | KTM | Duke 390 GEN3 | 2023–2024 | The official kit is "Duke 390 (2024-2026)". It does not say Gen 3 and does not cover 2023. |
| PT-093 | KTM | Duke 790 | 2018–2019 | The official kit covers 2019–2021. 2018 is not stated, and the kit was out of stock. |
| PT-096 | KTM | 790 Adventure S/R | 2019 | The official kit is "Adventure 790". S/R is not named, and the kit was out of stock. |
| PT-097 | KTM | KTM 1290 Super Duke/R | 2017–2018 | The official kit is "Superduke 1290". The R is not named. |
| PT-099 | KTM | KTM 1290 GT | 2017–2018 | The official kit covers 2018 only. |
| PT-116 | Royal Enfield | Continental GT 650 | 2020–2022 | Three official kits overlap (Euro 4, India spec, Euro 5). It depends on the bike's spec. |
| PT-117 | Royal Enfield | Interceptor 650 | 2020–2022 | Same as PT-116. |
| PT-131 | Royal Enfield | Goan Classic | 2024–2025 | The official kits are 2024 and 2026. 2025 is not stated. |
| PT-133 | Suzuki | GSXR 1000 | 2007–2011 | The row spans two kits (2007-2008 and 2008-2011). |
| PT-140 | Suzuki | VStorm 250 SX | 2021–2022 & 2025 | The official kits cover 2022–2023 and 2025. 2021 is not stated. |
| PT-170 | Yamaha | MT15 | 2019–2020 | The official kit covers 2020–2022. 2019 is not stated. |

**No PowerTRONIC listing found (`not_found`, 17 records)**

| Ref | Manufacturer | Model | Years | Why |
|---|---|---|---|---|
| PT-001 | Aprilia | RSV4 | 2014 | Aprilia appears only under FuelX. |
| PT-002 | Aprilia | RS457 | 2024 | FuelX only. |
| PT-043 | Kawasaki | ER-6N | 2012–2018 | No product. Only a 2015–2016 map file exists. |
| PT-046 | Kawasaki | Ninja 250SL | 2012–2016 | Not listed. |
| PT-051 | Kawasaki | Ninja 650R | 2019–2020 | Not listed (only Z650 2017 and FuelX). |
| PT-057 | Kawasaki | Versys 650 | 2012–2018 | FuelX only. |
| PT-094 | KTM | LC8/950 Adventure | 2008 | Not listed. |
| PT-105 | Piaggio | Vespa | Not specified | No Piaggio or Vespa product. The PDF gives no year. |
| PT-139 | Suzuki | VStorm 650 | 2004–2018 | The official kits are 2019 and 2022 only. |
| PT-143 | Triumph | Speed 400 | 2023 & 2025 | The Triumph 400 range is FuelX only. |
| PT-144 | Triumph | Scrambler 400 | 2023 & 2025 | The Triumph 400 range is FuelX only. |
| PT-145 | Triumph | Thruxton 400 | 2025 | The Triumph 400 range is FuelX only. |
| PT-146 | Triumph | T4 400 | 2025 | The Triumph 400 range is FuelX only. |
| PT-147 | TVS | Apache RTR 200 | 2016–2019 | Only "Apache RTR 200 4v (2023)" is listed. |
| PT-151 | TVS | Apache RTR 310 | 2024 | FuelX only. |
| PT-172 | Yezdi | Roadster | 2022 | Yezdi appears only under FuelX. |
| PT-173 | Yezdi | Scrambler | 2022 | Yezdi appears only under FuelX. |

**Also decide:** PT-018 BSA Goldstar MRP. The PDF says ₹25,500 and the store says ₹21,500. The row is verified but its MRP is not confirmed.

### 5b. Duplicate-candidate pairs

These are flagged but never merged.

| Pair | Model | Years | Status | Reason |
|---|---|---|---|---|
| PT-063 / PT-064 | Kawasaki ZX 6R | 2005–2006 / 2006–2007 | Verified / Needs verification | Both cover 2006 |
| PT-114 / PT-116 | Royal Enfield Continental GT 650 | 2018–2020 / 2020–2022 | Verified / Needs verification | Both cover 2020 |
| PT-115 / PT-117 | Royal Enfield Interceptor 650 | 2018–2020 / 2020–2022 | Verified / Needs verification | Both cover 2020 |

---

## 6. Customer display rules

All rules are in `src/lib/powertronic/constants.ts`. They are applied in `src/services/powertronic.ts`.

| Record state | Customer label | Explanation shown | Enquiry button |
|---|---|---|---|
| Inactive (`isActive = false`) | Hidden completely | — | — |
| OFFICIALLY_VERIFIED | **Compatible** | Listed by Race Dynamics for this motorcycle. We still confirm your exact bike before installation. The "Last verified" date is shown. | Installation enquiry |
| NEEDS_VERIFICATION / SOURCE_DOCUMENT | **To be confirmed** | On our reference list but not yet confirmed with Race Dynamics. The team confirms fitment before you order. | Installation enquiry |
| DISCONTINUED | **Discontinued** | No longer offered. Contact us for alternatives. | Ask about alternatives |
| NOT_CURRENTLY_SUPPORTED | **Not currently supported** | Not currently offered. Contact us for alternatives. | Ask about alternatives |

- **Price:** the Onespot price is shown only when `priceApproved` is true **and** `onespotPrice` is more than ₹0. Otherwise the page shows **"Price on request"**. Accessories follow the same rule using the product's approved price.
- **MRP:** "Manufacturer MRP" is shown only when `mrpConfirmedAt` is set and `referenceMrp` is more than ₹0. An unconfirmed reference MRP is never shown.
- **Never shown to customers:** admin notes, source details, source URLs, unconfirmed MRP and unapproved prices.
- **Year matching:** a record matches a year only if its year list includes that year. Records with no year (Piaggio Vespa) appear under "Year not listed / not sure".
- **Not found:** the selector and the list page show *"Can't find your motorcycle? Contact our team for compatibility assistance."* with links to the enquiry form and WhatsApp.
- **Installation enquiries** are saved as `Enquiry` type `INSTALLATION` (local count today: 0). The form is rate-limited to 5 per 10 minutes and has a honeypot field.

---

## 7. How to use

### Storefront

| Where | What |
|---|---|
| `/powertronic` | Overview, features and specs (with sources), the selector (`?make=&model=&year=` deep links), accessories, installation enquiry, FAQs and official links. The page includes the official closed-course and warranty wording. |
| `/powertronic/motorcycles` | Every visible record grouped by manufacturer, with a label legend. Each row opens the selector. |
| Shop by Bike year page | A PowerTRONIC card appears when a linked, **active** motorcycle has a record covering that year. |
| `/brands/race-dynamics` | PowerTRONIC block. The brand is active. |
| Footer and sitemap | Link "PowerTRONIC ECU"; the sitemap includes `/powertronic` and `/powertronic/motorcycles`. |

### Admin (Catalogue → PowerTRONIC)

| Page | ADMIN | STAFF |
|---|---|---|
| `/admin/powertronic`: list, KPIs, filters (manufacturer, status, source, price, duplicates, active) | ✔ | ✔ |
| Add or edit a record (`/new`, `/[id]`), with full history on the record | ✔ | ✔ (cannot change Onespot price, price approval or MRP confirmation) |
| Bulk: set status, set active/inactive | ✔ | ✔ |
| Bulk: set Onespot price, approve price | ✔ | ✘ |
| Export CSV (`/api/admin/powertronic/export`, uses the current filters) | ✔ | ✔ |
| Import CSV (`/admin/powertronic/import`, with dry run) | ✔ | ✘ |
| Manufacturers: create, rename (the slug never changes), delete (only with no motorcycles and no records) | ✔ | ✔ |
| Import history and change feed (`/history`) | ✔ | ✔ |

Rules enforced by the admin screens:

- Officially verified needs an official source URL (racedynamics.com or powertronicecu.com for bulk).
- Price approval needs a price above ₹0.
- A changed price loses its approval.
- Bulk actions apply only to the rows selected **on the current page**. The page size is 50.

### CSV (admin import and export)

The columns, in order, are:

`id, ref, manufacturer, model, variant, year_label, ecu_version, reference_mrp_inr, mrp_confirmed, onespot_price_inr, price_approved, status, source_type, source_ref, source_url, last_verified_at, active, admin_notes, motorcycle_slug`

- **Updates and new rows:** a row with an `id` updates that record. A row without an `id` creates a new record (source `MANUAL`). New rows need `manufacturer`, `model` and `year_label`.
- **Missing columns** are left unchanged. An empty cell clears the value. An empty boolean cell means "unchanged".
- **Formats:**
  - Booleans are `yes` or `no`.
  - Amounts are whole rupees (₹ and commas are allowed).
  - Dates are ISO.
  - `status` and `source_type` must be one of the enum values.
  - `manufacturer` must already exist.
  - `motorcycle_slug` must exist and belong to the same manufacturer.
- **Validation:** every row is validated before anything is written. A duplicate manufacturer + model + years is rejected, with the id of the existing record.
- **Edited flag:** CSV changes count as admin edits. They set `onespotEditedAt` and write history.
- **Export file:** UTF-8 with BOM, CRLF line endings and a spreadsheet formula guard.

### Re-import behaviour (CLI dataset import)

- **Key:** records are matched on manufacturer slug, model, variant and year label.
- **New rows:** created as Needs verification, with no Onespot price.
- **Existing rows:** only source fields are refreshed: `ref`, years, `referenceMrp`, `sourceRef` and the motorcycle link. Status, prices and verification are never touched.
- **Admin-edited rows** (`onespotEditedAt` set) are **skipped entirely**.
- **Logging:** every run writes an `ImportBatch` (kind `POWERTRONIC_IMPORT`) and change history.
- **Official step (`--apply-official`):**
  - Rows are set to verified only for `official_match` with an https URL on racedynamics.com or powertronicecu.com.
  - The MRP is confirmed only when the official price equals the reference MRP. A different price is written to the admin notes.
  - Admin-edited rows are skipped.
- **Dry run today against local:** 173 unchanged and 0 failed for both steps.

### Commands

```
npx tsx scripts/powertronic/build-dataset.ts                     # source document → data/*.json, *.csv
npx tsx scripts/powertronic/import.ts --dry-run                  # preview, writes nothing
npx tsx scripts/powertronic/import.ts                            # catalogue rows + 173 records (+ links file)
npx tsx scripts/powertronic/import.ts --apply-official data/powertronic-official-verification.json [--dry-run]
#   optional: --file <dataset.json>  --links <links.json>
#   --allow-remote is REQUIRED for any non-localhost database (the script refuses otherwise)
```

---

## 8. Database changes and production release checklist

**Migration `20261208120000_performance_fitment`:**

- New enums:
  - `FitmentStatus`: SOURCE_DOCUMENT, NEEDS_VERIFICATION, OFFICIALLY_VERIFIED, DISCONTINUED, NOT_CURRENTLY_SUPPORTED.
  - `FitmentSourceType`: SOURCE_DOCUMENT, OFFICIAL_WEBSITE, MANUFACTURER_CONFIRMATION, MANUAL.
- `EnquiryType` gains `INSTALLATION`.
- New tables:
  - `PerformanceFitment`: unique on (`productId`, `dedupeKey`), with indexes on manufacturer, motorcycle and status. Its foreign keys are Product (cascade), MotorcycleBrand (restrict), Motorcycle (set null) and User verifier (set null).
  - `PerformanceFitmentChange`: foreign keys to the fitment (cascade) and the user (set null).
- `ImportBatch.kind` is a string, so `POWERTRONIC_IMPORT` needs no migration.

**Release checklist (production)**

1. Get the owner's approval to release.
2. Back up production with `pg_dump` (custom format) and keep the file off the server.
3. Deploy the code. Apply the migration with `npx prisma migrate deploy` against production.
4. Run `import.ts --allow-remote --dry-run` against production. Check the result: 173 to create, 8 manufacturers to create, 64 links, 0 failed (the manufacturer and link counts can differ if production manufacturers or motorcycles differ from local).
5. Run `import.ts --allow-remote` (no `--dry-run`).
6. Run `import.ts --allow-remote --apply-official data/powertronic-official-verification.json`, first with `--dry-run` and then without. Expected result: 135 verified, 21 + 17 noted, 0 failed.
7. Review in Admin → PowerTRONIC. Check the totals in section 2 and decide on the section 5 records.
8. Set and approve Onespot prices (ADMIN). Confirm MRPs where appropriate.
9. **Only once prices are approved:** activate the "Performance Electronics" category and publish the three products.
10. Use official Race Dynamics images only after written authorisation.

**Pending production data change:** the Helmets category image goes live with the next deploy:
`https://res.cloudinary.com/pcacozen/image/upload/v1796675612/onespot/general/ehihv901pnvnkdwavlye.png`

- The local DB already has this URL.
- `src/lib/category-image.ts` keeps the helmet in frame (`object-[72%_50%]`).

The same deploy also ships uncommitted wording changes that remove the "demo store" text from the admin overview, the admin footer, the order payment card and the enquiry success message.

---

## 9. Known limitations / open items

- **Hero and Yezdi are inactive locally**, and so are their motorcycles. Their PowerTRONIC records still appear in the PowerTRONIC selector and list, because those pages do not filter on manufacturer state. The Shop by Bike card cannot appear for them.
- **20 of the 64 linked records point to inactive motorcycles**, so no Shop by Bike card appears for them. They are:
  - Hero: Xpulse 200 and 210.
  - Yezdi: Roadster.
  - KTM: 250 Adventure.
  - Triumph: Speed T4.
  - Royal Enfield: Classic 500, Thunderbird 500, Himalayan 411, Shotgun 650, Super Meteor 650, Classic 650, Scram 411, Guerrilla 450, GT 535 and Bear 650.
- **Honda CB H'Ness (PT-038)** is deliberately **not linked** to Shop by Bike (`honda-cb350` exists). Link it only after the 2021 question is settled.
- **Dominar 400 (PT-003) and Dominar 400 UG (PT-004)** are both linked to the single Motorcycle `bajaj-dominar-400`. The year decides which record shows.
- **Bulk actions** cover only the selected rows on the current page (50 per page). There is no "select all matching".
- **Official site wording:** PowerTRONIC is for closed-course use, and street use voids the Race Dynamics warranty. The storefront states this as Race Dynamics' policy, not Onespot's.
- **Official site gaps:** it does not label prices as MRP or say whether GST is included. Its stock status (8 large KTM/Husqvarna kits out of stock) reflects the time of the check only.
- **Official titles and URL slugs disagree** on some years (e.g. Dominar 400 UG, X440, NS 200). The product title was treated as authoritative.
- **NS 200 2016–2021 & 2023 (PT-006)** is verified, but a separate official "NS 200 (2020-2022)" kit overlaps 2020–2021. Confirm the kit for 2020–2021 bikes with Race Dynamics.
- **Honda "CBR 1000R" (PT-023, PT-024)** is officially "CBR 1000RR". The PDF name is kept as printed.
- **"Checked" dates:** the official check ran at 2026-12-07 20:30 UTC (8 Dec IST). Admin notes say "checked 2026-12-07" (UTC date).
- **Features and specifications** come from official pages and are each linked to their source. Installation manuals, maps and firmware were not read.

<!-- POWERTRONIC-2026-GENERATION -->
## 10. 2026 catalogue import — ECU generation (V3 / V4)

Added 2026-12-08. Each of the 173 records now has its own DRAFT listing product (e.g. "PowerTRONIC V4 ECU for KTM Duke 250 GEN3 (2024)") and an ECU-generation status checked against official pages. Rule: a year counts as V4-confirmed only when an official V4 kit's title and URL both cover it, or a V4 manual/map does; V4 is never inferred from V3.

| Generation status | Records |
|---|---|
| V4_VERIFIED | 41 |
| V3_VERIFIED | 4 |
| MULTIPLE_VERSIONS | 95 |
| NEEDS_MANUFACTURER_CONFIRMATION | 23 |
| NOT_FOUND_ON_OFFICIAL_SITE | 10 |

The official store sells **V4 kits only** (212 kits); V3 exists only as legacy manuals and maps. Customers see "PowerTRONIC V3/V4" only for verified rows; everything else reads "To be confirmed".

### 10a. Needs manufacturer confirmation (23)

| Ref | Motorcycle (as listed) | Notes |
|---|---|---|
| PT-004 | Bajaj Dominar 400 UG (2019-2024 & 2025) | Unconfirmed V4 year(s) 2023–2024: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2019–2024 (title; URL slug 2019–2020), 2025; V4 map: 2019–2022; V3 map: 2019–2021. Row years 2019–2025 → V4 confirmed: 2019–2022, 2025; V3 confirmed: 2019–2021. |
| PT-014 | Benelli TRK 502 (2021-2022 & 2024) | Official V4 kits name only the TRK 502X (2021–2022, 2024); no official kit, manual or map names the standard TRK 502. Same engine family, but fitment to the non-X model is not stated, so the generation for this exact bike is unconfirmed. V4 kit (official store): 2021–2022, 2024; V4 map: 2021. Row years 2021–2022, 2024 → V4 confirmed: 2021–2022, 2024; V3 confirmed: none. |
| PT-019 | Harley Davidson 440X (2024) | Generation is V4, but the year is unclear: the official kit title says X440 (2023) while its URL slug says 2024, and the V4 map says 440/440 X (2023). Nothing official states 2024 in a title. V4 kit (official store): 2023 (title; URL slug 2024); V4 map: 2023. Row years 2024 → V4 confirmed: none; V3 confirmed: none. |
| PT-039 | Husqvarna Svartpilen 250 (2020-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2023 (title; URL slug 2020–2022); V4 map: 2020–2022; V3 map: 2020–2021. Row years 2020–2023 → V4 confirmed: 2020–2022; V3 confirmed: 2020–2021. |
| PT-040 | Husqvarna Vitpilen 250 (2020-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2023 (title; URL slug 2020–2022); V4 map: 2020–2022; V3 map: 2020–2021. Row years 2020–2023 → V4 confirmed: 2020–2022; V3 confirmed: 2020–2021. |
| PT-049 | Kawasaki Ninja 650R (2006-2011) | V3 map names NINJA 650R (2006–2011). The only V4 kit for these years is titled Kawasaki EX 650R (2006–2011) and never says Ninja 650R; the V3 map page also lists EX-650R and NINJA 650R as separate entries. Whether the EX 650R V4 kit fits this bike (V3 only vs both generations) needs Race Dynamics confirmation. V3 map: 2006–2011. Row years 2006–2011 → V4 confirmed: none; V3 confirmed: 2006–2011. |
| PT-051 | Kawasaki Ninja 650R (2019-2020) | The bike family is supported officially, but not for these years. |
| PT-071 | KTM Duke 125 (2020-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2023 (title; URL slug 2020–2022); V4 map: 2020–2022; V3 map: 2020–2022. Row years 2020–2023 → V4 confirmed: 2020–2022; V3 confirmed: 2020–2022. |
| PT-074 | KTM Duke 200 (2020-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2024 (title; URL slug 2020–2022); V4 map: 2020–2022; V3 map: 2020–2022. Row years 2020–2023 → V4 confirmed: 2020–2022; V3 confirmed: 2020–2022. |
| PT-083 | KTM RC 125 (2020-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2023 (title; URL slug 2020–2022); V4 map: 2020–2022; V3 map: 2020–2022. Row years 2020–2023 → V4 confirmed: 2020–2022; V3 confirmed: 2020–2022. |
| PT-086 | KTM RC 200 (2020-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2024 (title; URL slug 2020–2022); V4 map: 2020–2022; V3 map: 2020–2022. Row years 2020–2023 → V4 confirmed: 2020–2022; V3 confirmed: 2020–2022. |
| PT-089 | KTM RC 390 (2020-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2024 (title; URL slug 2024); V4 manual: 2024; V4 map: 2020–2022; V3 map: 2020–2023. Row years 2020–2023 → V4 confirmed: 2020–2022; V3 confirmed: 2020–2023. |
| PT-090 | KTM Duke 390 GEN3 (2023-2024) | No official kit, manual or map names 2023. V4 kit (official store): 2024–2026 (title; URL slug 2024); V4 manual: 2024; V4 map: 2024. Row years 2023–2024 → V4 confirmed: 2024; V3 confirmed: none. |
| PT-100 | KTM Adventure 390 (2020-2024) | Unconfirmed V4 year(s) 2024: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2024 (title; URL slug 2020–2022); V4 manual: 2020–2023; V4 map: 2020–2022; V3 manual: 2020; V3 map: 2020–2023. Row years 2020–2024 → V4 confirmed: 2020–2023; V3 confirmed: 2020–2023. |
| PT-101 | KTM Adventure 250 (2021-2023) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2020–2023 (title; URL slug 2020–2022); V4 map: 2020–2022. Row years 2021–2023 → V4 confirmed: 2021–2022; V3 confirmed: none. |
| PT-118 | Royal Enfield Continental GT 650 (2023-2024) | Unconfirmed V4 year(s) 2024: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2023–2024 (title; URL slug 2023), 2021–2025 (title; URL slug 2021–2023); V4 manual: 2018–2023. Row years 2023–2024 → V4 confirmed: 2023; V3 confirmed: none. |
| PT-119 | Royal Enfield Interceptor 650 (2023-2024) | Unconfirmed V4 year(s) 2024: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2023–2024 (title; URL slug 2023), 2021–2025 (title; URL slug 2021–2023); V4 manual: 2018–2023. Row years 2023–2024 → V4 confirmed: 2023; V3 confirmed: none. |
| PT-121 | Royal Enfield Super Meteor 650 (2023-2024 & 2025) | Unconfirmed V4 year(s) 2024–2025: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2023–2025 (title; URL slug 2023); V4 manual: 2023; V4 map: 2023. Row years 2023–2025 → V4 confirmed: 2023; V3 confirmed: none. |
| PT-124 | Royal Enfield Scram 411 (2022-2024) | Unconfirmed V4 year(s) 2023–2024: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2021–2024 (title; URL slug 2021–2022); V4 map: 2021–2022. Row years 2022–2024 → V4 confirmed: 2022; V3 confirmed: none. |
| PT-129 | Royal Enfield Himalayan 450 (2023-2024) | Unconfirmed V4 year(s) 2023: only an official product title covers them, and that product’s URL slug (and any manual/map) does not. V4 kit (official store): 2023–2025 (title; URL slug 2024); V4 manual: years not stated; V4 map: 2024. Row years 2023–2024 → V4 confirmed: 2024; V3 confirmed: none. |
| PT-131 | Royal Enfield Goan Classic (2024-2025) | No official kit, manual or map names 2025. V4 kit (official store): 2024, 2026. Row years 2024–2025 → V4 confirmed: 2024; V3 confirmed: none. |
| PT-140 | Suzuki VStorm 250 SX (2021-2022 & 2025) | No official kit, manual or map names 2021. V4 kit (official store): 2022–2023, 2025; V4 manual: 2022–2023; V4 map: years not stated, 2025. Row years 2021–2022, 2025 → V4 confirmed: 2022, 2025; V3 confirmed: none. |
| PT-147 | TVS Apache RTR 200 (2016-2019) | The bike family is official (V4 kit and V4 map for Apache RTR 200 4V, 2023 only), but nothing official names 2016–2019. Reclassified from NOT_FOUND for consistency with Ninja 650R 2019–2020 (PT-051), which has the same situation. |

### 10b. Not found on the official site (10)

| Ref | Motorcycle (as listed) | Notes |
|---|---|---|
| PT-001 | Aprilia RSV4 (2014) | No PowerTRONIC kit, manual or map names any Aprilia model. The shop-by-bike Make dropdown lists Aprilia, but that finder is script-driven and shared with FuelX; the store category PowerTRONIC V4 has no Aprilia product. |
| PT-002 | Aprilia RS457 (2024) | No PowerTRONIC kit, manual or map for the RS457. Earlier verification found FuelX-only listings for this bike (FuelX ignored). |
| PT-105 | Piaggio Vespa (-) | No Piaggio or Vespa PowerTRONIC kit, manual or map. The price list gives no years. |
| PT-143 | Triumph Speed 400 (2023 & 2025) | No official PowerTRONIC kit, manual or map for the Triumph Speed 400. Triumph appears in the script-driven Make dropdown, but only Street Triple 765 RS kits exist in the V4 category. |
| PT-144 | Triumph Scrambler 400 (2023 & 2025) | No official PowerTRONIC kit, manual or map for the Triumph Scrambler 400. |
| PT-145 | Triumph Thruxton 400 (2025) | No official PowerTRONIC kit, manual or map for the Triumph Thruxton 400. |
| PT-146 | Triumph T4 400 (2025) | No official PowerTRONIC kit, manual or map for the Triumph T4 400. |
| PT-151 | TVS Apache RTR 310 (2024) | No official listing for the Apache RTR 310. The only other new TVS V4 kit is Apache RTX 300 (2026), a different model. |
| PT-172 | Yezdi Roadster (2022) | No official PowerTRONIC kit, manual or map for Yezdi. Yezdi appears only in the script-driven Make dropdown. |
| PT-173 | Yezdi Scrambler (2022) | No official PowerTRONIC kit, manual or map for Yezdi. Yezdi appears only in the script-driven Make dropdown. |

### 10c. V3 only (4) — no V4 kit on sale

| Ref | Motorcycle (as listed) | Notes |
|---|---|---|
| PT-046 | Kawasaki Ninja 250SL (2012-2016) | V3 map: 2012–2016. Row years 2012–2016 → V4 confirmed: none; V3 confirmed: 2012–2016. |
| PT-057 | Kawasaki Versys 650 (2012-2018) | V3 map: 2012–2018. Row years 2012–2018 → V4 confirmed: none; V3 confirmed: 2012–2018. |
| PT-094 | KTM LC8/950 Adventure (2008) | V3 map: 2008. Row years 2008 → V4 confirmed: none; V3 confirmed: 2008. |
| PT-139 | Suzuki VStorm 650 (2004-2018) | V3 manual: years not stated; V3 map: 2004–2018. Row years 2004–2018 → V4 confirmed: none; V3 confirmed: 2004–2018. |

### 10d. Rows with recorded discrepancies (76)

| Ref | Motorcycle | Discrepancy |
|---|---|---|
| PT-004 | Bajaj Dominar 400 UG (2019-2024 & 2025) | Official product title says 2019-2024 but its URL slug says 2019-2020. 2025 is covered by a separate official product titled Dominar 400 (2025), which does not say UG. Years 2023–2024 rest only on a product title that disagrees with its URL slug. |
| PT-006 | Bajaj NS 200 (2016-2021 & 2023) | Official product title NS 200 (2016-2021) has URL slug 2016-2019, and a second official product covers NS 200 (2020-2022), so 2020-2021 appear in two kits. 2023 is listed officially as Pulsar NS 200 (2023). |
| PT-009 | Bajaj NS400Z (2024) | Official name is Pulsar NS 400Z; V4 map label says NS 400 (2024). |
| PT-014 | Benelli TRK 502 (2021-2022 & 2024) | Name: price list says TRK 502; every official listing says TRK 502X. Official TRK 502X kits are ₹25,500 (same as the PDF), but no official price exists for the TRK 502 itself. Price list says TRK 502; official name is TRK 502X. |
| PT-015 | Benelli Leoncino (2023) | Price list says Leoncino; official name is Leoncino 500. Official kit is Leoncino 500 (2023); confirm the price-list "Leoncino" is the 500. |
| PT-018 | BSA Goldstar (2024) | MRP: PDF ₹25,500 vs official store ₹21,500 for "PowerTRONIC- BSA GOLD STAR 650 INDIA SPEC ONLY (2024)" (store price is not labelled MRP; GST not stated). PDF value kept. Official kit is titled GOLD STAR 650 INDIA SPEC ONLY. |
| PT-019 | Harley Davidson 440X (2024) | Price list says 440X (2024); official product title says X440 (2023) while its URL slug says 2024, and the V4 map says 440/440 X (2023). |
| PT-020 | Hero Xpulse 200 2V (2019-2021) | Official V4 store splits this range into Xpulse 200 Fi (2019-2020) and Xpulse 200 2V (2020-2021). |
| PT-023 | Honda CBR 1000R (2004-2007) | Price list says CBR 1000R; the official V4 product says CBR 1000RR, while the V3 map says CBR 1000R. |
| PT-024 | Honda CBR 1000R (2008-2016) | Price list says CBR 1000R; the official V4 product says CBR 1000RR, while the V3 map says CBR 1000R. |
| PT-025 | Honda CBR 150R (2002-2017) | Official V4 product covers only 2012-2017, but the V4 map and V3 map both say 2002-2017. |
| PT-027 | Honda CBR 600 (2007-2012) | Price list says CBR 600; official name is CBR 600R. Price list "CBR 600" does not give the suffix; both official sources say CBR 600R (confirm it is not a CBR 600RR/600F). |
| PT-038 | Honda CB H'Ness (2020-2021) | Official V4 product is titled H'NESS (2020) only. 2021 is covered only by the V4 installation manual title (2020-2025). |
| PT-039 | Husqvarna Svartpilen 250 (2020-2023) | Official product title says 2020-2023 but its URL slug and V4 map say 2020-2022. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-040 | Husqvarna Vitpilen 250 (2020-2023) | Official product title says 2020-2023 but its URL slug and V4 map say 2020-2022. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-041 | Husqvarna Svartpilen 401 (2024) | Official product 'PowerTRONIC Husqvarna Svartpilen 401 (2024-2025)': title years 2024-2025 vs URL slug years 2024. |
| PT-043 | Kawasaki ER-6N (2012-2018) | No official V4 store kit for ER-6N. The V4 maps page lists an ER6N map for 2015-2016 only. 2012–2014 and 2017–2018 are V3-only; no V4 kit is sold. |
| PT-046 | Kawasaki Ninja 250SL (2012-2016) | V3-only (legacy map); the official store sells no kit for this bike. |
| PT-049 | Kawasaki Ninja 650R (2006-2011) | Name: no official V4 listing uses "Ninja 650R" for 2006–2011; the closest is "EX 650R (2006–2011)" at ₹25,500 (same as the PDF). No V4 kit is sold under this bike name. No official V4 kit is titled Ninja 650R (2006-2011). The closest official V4 kit is EX 650R (2006-2011). |
| PT-051 | Kawasaki Ninja 650R (2019-2020) | No official kit, manual or map covers Ninja 650R 2019-2020. The V4 maps page lists Kawasaki Ninja 650 (2021) only; the V3 maps stop at 2018. |
| PT-057 | Kawasaki Versys 650 (2012-2018) | V3-only (legacy map); the official store sells no kit for this bike. |
| PT-064 | Kawasaki ZX 6R (2006-2007) | Price list range 2006-2007 spans two official kits: ZX6R/ZX636 (2005-2006) and (2007-2008). Each year needs a different kit. |
| PT-065 | Kawasaki Ninja 1000 (2019-2020) | Official V4 kits cover 2019 only (2018-2019 and 2019 products). For 2020 only the V3 map exists, labelled NINJA 1000 (2020)_NC; the site does not explain _NC. |
| PT-066 | Kawasaki ZX25R (2020-2021) | Official product title says 2020-2022 but its URL slug says 2020. |
| PT-068 | Kawasaki KLX 230 (2024-2025) | Official kit is titled (CKD) India Spec Only. |
| PT-069 | KTM Duke 125 (2012-2016) | The V3 manual link 'KTM Duke 125 (2012-2016)' points to the Duke 390 2012-2016 PDF. |
| PT-071 | KTM Duke 125 (2020-2023) | Official product title says 2020-2023 but its URL slug and V4 map say 2020-2022. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-072 | KTM Duke 200 (2012-2016) | The V3 manual link 'KTM Duke 200 (2012-2016)' points to the Duke 390 2012-2016 PDF. |
| PT-074 | KTM Duke 200 (2020-2023) | Official product title says 2020-2024 but its URL slug and V4 map say 2020-2022. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-077 | KTM Duke 250 (2020-2023) | Official product title says 2020-2023 but its URL slug and V4 map say 2020-2022. |
| PT-079 | KTM Duke 390 (2017-2019) | V3 manual title says 2017-2020 but its PDF filename says 2017-2019. |
| PT-080 | KTM Duke 390 (2020-2023) | Official product title says 2020-2023 but its URL slug and V4 map say 2020-2022. |
| PT-083 | KTM RC 125 (2020-2023) | Official product title says 2020-2023 but its URL slug and V4 map say 2020-2022. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-084 | KTM RC 200 (2012-2016) | V3 manual title says 2012-2016 but its PDF filename says 2014-2016. |
| PT-086 | KTM RC 200 (2020-2023) | Official product title says 2020-2024 but its URL slug and V4 map say 2020-2022. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-087 | KTM RC 390 (2012-2016) | V3 manual title says 2012-2016 but its PDF filename says 2014-2016. |
| PT-089 | KTM RC 390 (2020-2023) | Official product title says RC 390 (2020-2024) but its URL slug and the V4 manual PDF say 2024. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-090 | KTM Duke 390 GEN3 (2023-2024) | Price list says 2023-2024; official Gen 3 listings cover 2024 onward only (kit 2024-2026, manual and map 2024). 2023 is not named. Official product 'PowerTRONIC KTM Duke 390 (2024-2026)': title years 2024-2026 vs URL slug years 2024. |
| PT-091 | KTM Duke 250 GEN3 (2024) | Official product 'PowerTRONIC KTM Duke 250 (2024-2025)': title years 2024-2025 vs URL slug years 2024. Official kit URL says india-spec-only; the title does not say Gen 3. |
| PT-093 | KTM Duke 790 (2018-2019) | Official V4 product and maps say 2019-2021; the V4 manual PDF filename and V3 manual title say 2018-2019. 2018 is supported only by the manuals. |
| PT-094 | KTM LC8/950 Adventure (2008) | V3-only (legacy map); the official store sells no kit for this bike. |
| PT-096 | KTM 790 Adventure S/R (2019) | Official V4 kit is "Adventure 790" (S/R not named); the V3 map names Adventure 790 S/R. |
| PT-097 | KTM KTM 1290 Super Duke/R (2017-2018) | Official V4 kit is "Superduke 1290" (R not named); the V3 map names 1290 Super Duke R. |
| PT-099 | KTM KTM 1290 GT (2017-2018) | Official V4 kit is 1290 GT (2018) only. 2017 is named only by the V3 map (2017-2019). |
| PT-100 | KTM Adventure 390 (2020-2024) | Official product title says 2020-2024 but its URL slug and V4 map say 2020-2022, and the V4 manual PDF says 2020-2023. Years 2024 rest only on a product title that disagrees with its URL slug. |
| PT-101 | KTM Adventure 250 (2021-2023) | Official product title says 2020-2023 but its URL slug and V4 map say 2020-2022. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-103 | Moto Morini X-Cape (2024) | Official kit is titled X-Cape 650 India Spec Only. |
| PT-104 | Moto Morini Seiemmezzo (2025) | Official kit is titled India Spec Only. |
| PT-105 | Piaggio Vespa (-) | Price list gives no year and no Vespa model. |
| PT-112 | Royal Enfield Himalayan 411 EFI (BS6) (with choke) Type I (2020 & 2021) | Official product title says 2020-2023 but its URL slug says 2020-2022. |
| PT-113 | Royal Enfield Himalayan 411 EFI  (BS6) (without choke) Type II (2021-2022) | Official product title says 2021-2024 but its URL slug says 2020-2023. |
| PT-116 | Royal Enfield Continental GT 650 (2020-2022) | Official V4 store has three overlapping kits for these years (Euro 4 2018-2022, Euro 5/5+ 2021-2025, India Spec 2021-2022). The correct kit depends on emission spec and market, which the price list row does not state. Official product 'PowerTRONIC Royal Enfield Interceptor/GT 650 EURO 5/5+ (2021-2025)': title years 2021-2025 vs URL slug years 2021-2023. |
| PT-117 | Royal Enfield Interceptor 650 (2020-2022) | Official V4 store has three overlapping kits for these years (Euro 4 2018-2022, Euro 5/5+ 2021-2025, India Spec 2021-2022). The correct kit depends on emission spec and market, which the price list row does not state. Official product 'PowerTRONIC Royal Enfield Interceptor/GT 650 EURO 5/5+ (2021-2025)': title years 2021-2025 vs URL slug years 2021-2023. |
| PT-118 | Royal Enfield Continental GT 650 (2023-2024) | Euro 5/5+ product title says 2021-2025 but its URL slug says 2021-2023. Years 2024 rest only on a product title that disagrees with its URL slug. |
| PT-119 | Royal Enfield Interceptor 650 (2023-2024) | Euro 5/5+ product title says 2021-2025 but its URL slug says 2021-2023. Years 2024 rest only on a product title that disagrees with its URL slug. |
| PT-120 | Royal Enfield Shotgun 650 (2024) | Official product 'PowerTRONIC Royal Enfield Shotgun 650 (2024-2025)': title years 2024-2025 vs URL slug years 2024. |
| PT-121 | Royal Enfield Super Meteor 650 (2023-2024 & 2025) | Official product 'PowerTRONIC Royal Enfield Super Meteor 650 (2023-2025)': title years 2023-2025 vs URL slug years 2023. Years 2024–2025 rest only on a product title that disagrees with its URL slug. |
| PT-122 | Royal Enfield Bear 650 (2025) | Official kit URL says india-spec-only. |
| PT-124 | Royal Enfield Scram 411 (2022-2024) | Official product title says 2021-2024 but its URL slug and V4 map say 2021-2022. Years 2023–2024 rest only on a product title that disagrees with its URL slug. |
| PT-127 | Royal Enfield Scram 440 (2025) | Official kit URL says india-spec-only. |
| PT-128 | Royal Enfield Guerrilla 450 (2024) | Official product 'PowerTRONIC Royal Enfield Guerrilla 450 (2024-2025)': title years 2024-2025 vs URL slug years 2024. |
| PT-129 | Royal Enfield Himalayan 450 (2023-2024) | Official product 'PowerTRONIC Royal Enfield Himalayan 450 (2023-2025)': title years 2023-2025 vs URL slug years 2024. Years 2023 rest only on a product title that disagrees with its URL slug. |
| PT-131 | Royal Enfield Goan Classic (2024-2025) | Official V4 kits are Goan Classic 350 (2024) and (2026). No official listing names 2025, which the price list includes. |
| PT-133 | Suzuki GSXR 1000 (2007-2011) | Official V4 store splits this range into two kits, GSX-R1000 (2007-2008) and (2008-2011), which overlap at 2008. |
| PT-139 | Suzuki VStorm 650 (2004-2018) | V3-only for 2004–2018; official V4 kits exist only for V-Strom 650 (2019) and (2022), outside this row. |
| PT-140 | Suzuki VStorm 250 SX (2021-2022 & 2025) | Price list includes 2021, but official V4 listings cover only 2022-2023 and 2025. |
| PT-147 | TVS Apache RTR 200 (2016-2019) | Years: price list 2016–2019; the only official listing is Apache RTR 200 4V (2023). No V3 or V4 evidence for 2016–2019. |
| PT-149 | TVS Apache RR 310 BS6 (2021-2023) | Official titles do not say BS6; three separate year kits (2021, 2022, 2023). |
| PT-156 | Yamaha R1 (2004-2014) | V4 map says YZF R1 (2001-2014) but the V4 product says 2004-2014. |
| PT-160 | Yamaha R15 V 1 (2008-2014) | The V3 manual link 'YZF R15 V1' points to the R15 V3.0 PDF. |
| PT-161 | Yamaha R15 V 2 (2011-2013) | The V3 manual link 'YZF R15 V2' points to the R15 V3.0 PDF. The V4 maps page lists R15 V2 for 2014-2017 only, not 2011-2013. |
| PT-162 | Yamaha R15 V 2 (2014-2017) | The V3 manual link 'YZF R15 V2' points to the R15 V3.0 PDF. |
| PT-164 | Yamaha R15 V 3 (2020-2022) | Official product title says 2020-2022 but its URL slug and V4 map say 2020-2021. |
| PT-165 | Yamaha R15 V 4/M (2022-2023 & 2025) | Official product 'POWERTRONIC YAMAHA R15/M V4 (2022-2023)': title years 2022-2023 vs URL slug years 2022. |
| PT-170 | Yamaha MT15 (2019-2020) | Official V4 kit and map start at 2020. 2019 is named only by the V3 map (2019-2021). Product title says 2020-2022 but its URL slug says 2020-2021. |
| PT-171 | Yamaha Aerox (2021 & 2025) | Price list says Aerox; official name is Aerox 155. |

Full evidence URLs and per-year notes for every row: `data/powertronic-2026-matching.json`.
