# PowerTRONIC 2026 catalogue import — report

Generated 2026-12-08. Source of truth for names, years and MRP: the owner's **POWERTRONIC Pricelist 2026.pdf** (6 pages).
Official website used for product generation (V3/V4), images and specifications: powertronicecu.com and racedynamics.com.
Everything below describes the **local** database; nothing has been deployed or written to production.

## 1. Totals

| Measure | Total |
|---|---|
| Manufacturers | 20 |
| Distinct motorcycle models (manufacturer + model) | 135 |
| Model-year entries (PDF rows) | 173 |
| Products extracted (ECU rows + accessories) | 175 |
| Products matched to an existing record | 173 of 173 |
| Motorcycle-specific listing products imported | 173 (all DRAFT) |
| Accessory listings | 2 (Map Switch ₹1,999, Quickshifter ₹13,000; DRAFT) |
| V4 matches (V4_VERIFIED) | 41 |
| V3 matches (V3_VERIFIED) | 4 |
| Both generations listed (MULTIPLE_VERSIONS) | 95 |
| Requiring manufacturer confirmation | 23 |
| Not found on the official site | 10 |
| Prices extracted | 175 |
| MRP matches official store | 153 |
| MRP differs from official store | 1 |
| MRP only in the PDF (no official price) | 19 |
| Official images found (candidates) | 29 |
| Images authorised and uploaded to Cloudinary | 10 |
| Images awaiting permission | 0 |
| Duplicate candidates | 3 pairs (6 records), flagged not merged |
| Rows with recorded PDF-vs-official discrepancies | 76 |
| Onespot selling prices approved | 0 |
| Listings published | 0 |

## 2. How the import was done (8 agents + lead)

| Agent | Output |
|---|---|
| 1 · PDF extraction | `data/powertronic-2026-products.json` / `.csv` — every row with page number and the text exactly as printed; cross-checked 173/173 against the existing records, 0 price differences |
| 2 · Official research | `data/powertronic-generation-research.json` — V3/V4 evidence per row (official V4 store data for 212 kits, V4 manuals and maps, V3 manuals and maps) |
| 3 · Product matching | `data/powertronic-2026-matching.json` — final generation status, evidence URLs, official product page, MRP verification and discrepancy notes per row |
| 4 · Database | listing products, PDF provenance, matching import, publish rules, CLI (`scripts/powertronic/import.ts`) |
| 5 · Frontend | `/brands/race-dynamics/powertronic` collection with filters, PowerTRONIC product pages, compatibility checker, gallery |
| 6 · Images | `data/powertronic-image-matching.json`, `data/powertronic-image-sources.json` |
| 7 · Admin | Catalogue › Race Dynamics › PowerTRONIC: generation, price, publish, bulk, CSV, logs |
| 8 · QA | see the QA section of the pull request |

## 3. Rules applied

- PDF values are never changed. Where the readable name differs from the print (hyphen vs en dash, spacing, one spelling), the exact printed text is stored separately (`pdfModelText`, `pdfYearText`, `pdfManufacturerText`) and every difference is in the change history — see the price-validation report.
- V3/V4 is never inferred. A year counts as V4-confirmed only when an official V4 kit's title **and** URL both cover it, or a V4 manual/map does. Bike generation names (R15 V3, Duke Gen 3) are not ECU generations.
- "V3"/"V4" appears in a product name only when that generation is verified.
- Listings are DRAFT with no Onespot price. Publishing requires: officially verified fitment, verified generation, approved Onespot price, active, not a duplicate candidate, a photo (own or verified-generation family photo) and a description.
- The PDF MRP is shown to customers labelled "MRP (Race Dynamics 2026 price list)", except where it differs from the official store (BSA Goldstar).
- No Onespot dealership status is claimed anywhere.

## 4. Commands (local; production needs `--allow-remote` and approval)

```
npx tsx --conditions=react-server scripts/powertronic/import.ts                       # base dataset import
npx tsx --conditions=react-server scripts/powertronic/import.ts --sync-listings        # create/refresh the 173 listings
npx tsx --conditions=react-server scripts/powertronic/import.ts --apply-pdf data/powertronic-2026-products.json
npx tsx --conditions=react-server scripts/powertronic/import.ts --apply-matching data/powertronic-2026-matching.json
npx tsx --conditions=react-server scripts/powertronic/import.ts --sync-listings        # again, so names pick up V3/V4
npx tsx --conditions=react-server scripts/powertronic/import-images.ts                 # image records (permission pending)
```
Every step supports `--dry-run`, is idempotent and skips records an admin has edited.

## 5. Errors and unresolved discrepancies

- Import errors: **0** (extraction, listing sync, PDF provenance, matching, image import).
- **BSA Goldstar (PT-018):** PDF ₹25,500 vs official store ₹21,500 (India-spec kit). PDF kept; MRP hidden from customers.
- **23 rows need Race Dynamics to confirm years/generation**, and 10 rows are not on the official site — listed in the compatibility report.
- **Name differences** between PDF and official site (e.g. TRK 502 vs 502X, CBR 1000R vs 1000RR, Ninja 650R vs EX 650R) — PDF names kept.
- **More than one official kit** for some rows (e.g. Interceptor/Continental GT 650: Euro 4, Euro 5/5+, India Spec) — confirm the kit with the customer before ordering.
- **Wrong PDFs behind official V3 manual links** (Duke 125/200 open the Duke 390 manual; R15 V1/V2 open the R15 V3.0 manual) — excluded as evidence.
- Full per-row notes: `data/powertronic-2026-matching.json` (`discrepancyNotes`).

## 6. QA (agent 8) — all 8 checks passed

Data integrity, 15 prices against the PDF renders, 8 generation spot-checks against official pages, storefront (desktop and 375px, filters, redirect, checker, no third-party image requests), a publish → product page → cart → checkout review flow (restored afterwards; no order placed), admin, idempotent re-runs, and typecheck / lint / 189 tests / production build.

Open decisions before go-live:
1. **Stock — decided 2026-12-08: enquiry-first, stock 0.** Listings stay at stock 0. A published listing with no stock shows the approved Onespot price, "Supplied to order…" and an "Enquire on WhatsApp" button instead of an "Out of stock" buy box. Setting stock on a listing turns Add to cart on for that listing. Generic product cards elsewhere in the shop still say "Out of stock" for 0-stock items.
2. **V4 evidence quality:** some V4_VERIFIED rows rest only on the official store's kit page, whose description text is identical on every kit; maps/manuals are stronger evidence.
3. **Both-generation bikes (95):** they show no photo and cannot be published until the generation is confirmed for the exact bike, or a photo is added to the listing.
4. **Image permission evidence:** add the written Race Dynamics permission details to each image's permission note.
