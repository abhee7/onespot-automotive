# PowerTRONIC and FuelX: final report

2026-12-15, branch `feature/fuelx-ecu-fuel-management`. All data work was done on the local database. The live site, its database and `main` were not touched.

The audit that came first is in [POWERTRONIC-FUELX-AUDIT.md](POWERTRONIC-FUELX-AUDIT.md).

## 1. Architecture

- FuelX uses the same record type as PowerTRONIC (`PerformanceFitment`), separated by a product-line field. V3/V4 applies to PowerTRONIC only.
- The Red Rooster pipeline (staging, duplicate check, draft import, image permission, batches, logs) now handles several manufacturers. There is no second importer.
- One set of publish rules is used by every publish button and every importer.

## 2. What the specialist audits found

| Audit | Main findings | Result |
|---|---|---|
| Architecture | Categories could not be nested; pipeline tied to one supplier | Fixed |
| PowerTRONIC | General Publish button skipped the compatibility rules; three V3 records rested on calibration maps only | Fixed |
| FuelX research | FuelX Pro is no longer sold on the official store; the site gives no permission to reuse its photos | Recorded; photos uploaded after the owner confirmed permission on 2026-12-15 |
| Admin | No FuelX screens, no evidence list, no duplicate decision | Built |
| QA and security | Deleting a family product could have removed its motorcycle records; two stock faults outside this task | All fixed |

The final build check also found that the sync button caused the whole project folder, local database backups included, to be packed into the admin server bundle. This was never deployed. File access is now limited to `data/`, and backups and secrets are excluded in `next.config.ts`.

## 3. Files

About 110 files. The main ones:

- Import: `src/services/admin/catalogue/` (`sources`, `evaluate`, `ecu-map`, `ecu-link`, `ecu-import`, `ecu-research`, `images`)
- PowerTRONIC rules: `src/services/admin/powertronic-gate.ts`, `powertronic-builders.ts`, `powertronic-evidence.ts`
- FuelX admin: `src/services/admin/fuelx.ts`, `src/actions/admin/fuelx.ts`, `src/app/admin/(panel)/fuelx/`, `src/components/admin/fuelx/`
- Storefront: `src/services/fuelx.ts`, `src/lib/ecu/compat.ts`, `src/components/fuelx/`, `src/app/(store)/brands/race-dynamics/fuelx/`
- Categories: `src/services/admin/ecu-category.ts`, `src/services/catalog-filters.ts`

## 4. Database migration

`20261215140000_ecu_fuel_management`. It only adds: category parent, product line, evidence table, image format/size/content hash, exact compatibility years. Deleting a family product that has motorcycle records is now refused by the database too.

## 5. PowerTRONIC

| | Count |
|---|---|
| Official kits read | 212 |
| Linked to an existing listing | 123 |
| Covered by existing records | 34 |
| New draft listings (PT-1001 onwards) | 54 |
| Possible duplicate, waiting for a decision | 1 |
| Accessories linked (map switch, quickshifter) | 2 |
| **Motorcycle records now** | **227** (189 officially verified, 38 need verification) |

Generation: 95 V4, 1 V3, 95 with both versions, 26 need the manufacturer's confirmation, 10 not found on the official site.

## 6. FuelX

| | Records | Draft listings | Status |
|---|---|---|---|
| FuelX Lite | 206 | 204 | 204 verified, 2 hidden |
| FuelX Pro | 33 | 0 | all hidden: named in manuals only, not on sale |
| FuelX Pro+ | 227 | 225 | 225 verified, 2 hidden |

"Verified" means the official store has a product page for exactly that motorcycle, or an official document names it.

## 7. Official sources

- Store catalogue and product pages: https://powertronicecu.com/ (each record keeps its own page address and the date checked)
- Manuals: PDF files on the same site, linked from each record
- Evidence stored: 661 product pages, 279 installation manuals, 223 calibration maps, 173 price-list entries. Maps never count as proof.

## 8. Images

| | Different photos | Status |
|---|---|---|
| PowerTRONIC | 10 | in Cloudinary |
| FuelX | 63 source files, 61 after removing identical copies | in Cloudinary: 1,262 uses, plus 13 held back |

Details: [ECU-IMAGE-UPLOAD-REPORT.md](ECU-IMAGE-UPLOAD-REPORT.md). New uploads go to the product folders you specified and are stored once each. Existing photos keep their current addresses, so nothing on the site breaks.

The owner confirmed Race Dynamics' permission for the FuelX photos on 2026-12-15. All 429 FuelX drafts now have product photos. 39 Pro+ listings also show dyno charts from their official page, with the manufacturer's "up to ...% gain" claims. The owner decided on 2026-12-15 to show these charts to customers; they come after the product photos.

Race Dynamics reuses some of these charts on pages of other motorcycles. 13 entries on 8 Pro+ listings named a different motorcycle, so they are held back and the importer does the same from now on: Fantic 125, Hero XMR 210, KTM Adventure 250 (2025), Adventure 390 R, Enduro R 390, SMC R 390, RC 390 and Royal Enfield Scram 411.

## 9. Unverified records

- 38 PowerTRONIC records need verification. 15 more are listed by Race Dynamics but their ECU version is not confirmed. Customers see "Compatibility needs confirmation" for both.
- 37 FuelX records come from manuals only and are hidden.
- PT-046, PT-057 and PT-094 went from V3 back to "needs confirmation".
- PT-139 (Suzuki V-Strom 650) keeps V3 on an undated official manual.
- PT-043 (Kawasaki ER-6N) lists both versions, but only a map supports V4.

## 10. Admin

- New menu group: FuelX list, add and detail pages, photos, duplicates and history.
- Evidence list and "Add evidence" on every PowerTRONIC and FuelX record.
- Manufacturer switch on Catalogue import.
- For FuelX, price, approval, publishing, archiving and verification are for admins only. For PowerTRONIC, staff can still verify and publish as before, but only an admin can set or approve the price.

## 11. Storefront

- "ECU & Fuel Management" under Performance Accessories. The 10 main categories are unchanged.
- FuelX collection with filters, and a selector: manufacturer, model, variant, year. It asks when the configuration matters and does not guess.
- FuelX product page with specifications, manuals and compatibility. Enquiry first, no online purchase.
- The three agreed compatibility labels on both product families.

## 12. Tests and results

| Check | Result |
|---|---|
| TypeScript, ESLint | 0 errors |
| Unit tests | 613 passed; 5 expected failures that document older faults |
| Prisma validate, migration status, schema drift | valid, up to date, none |
| Production build | passed, no warnings |
| Repeat import | 0 new, 0 changed listings |
| Red Rooster dry run | same result as before the change |
| 33 store and admin pages on the production build | all load |
| Admin pages and export without sign-in | redirected / refused |
| Price, approve, publish a FuelX listing in the browser | passed; unpublished listing gives 404 |
| Search, wishlist, cart, checkout at phone size | passed |

The publish and checkout tests ran on a temporary copy of the local database, which has been deleted.

The FuelX photo upload was run for real on the local admin on 2026-12-15: no failures, and all 61 files load from Cloudinary. Not tested: the staff role in the browser (covered by unit tests), and the migration on the live database.

## 13. Waiting for you

1. **WhatsApp number.** None is set, on the local copy or the live site, so every "Enquire on WhatsApp" button opens WhatsApp without a recipient. Set it in Admin > Settings before the release.
2. Release approval. The owner approved the 2026 price list MRPs on 2026-12-15 (479 listings, both accessories) and had the 345 listings that pass every check published on the local copy (152 FuelX Lite, 154 FuelX Pro+, 39 PowerTRONIC). All 345 product pages load with the right price. The live site is unchanged.
3. **Before taking real orders on the live site:** contact details (phone, email, address are all empty), the shipping fee (Rs 149, free from Rs 4,999: sample values until confirmed), and pages for returns, shipping and privacy, which the site does not have. The site also asks search engines not to list it (`robots` in `src/app/layout.tsx`).
4. Prices for the 177 listings that are not in the price lists. Both are listed in [ECU-PRICE-REPORT.md](ECU-PRICE-REPORT.md).
5. Honda CB 350 (2025): same kit as PT-037 (CB350RS) or a separate one?
6. Three possible duplicate pairs: PT-063/064, PT-114/116, PT-115/117.
7. PT-139 and PT-043: confirm the ECU version with Race Dynamics.
8. Whether Vercel preview deployments use the live database. If they do, a preview would run the migration on it.

### Ordering without stock (owner's choice, 2026-12-15)

Published PowerTRONIC and FuelX listings can be ordered with stock 0, marked "Supplied to order", up to 10 per order. The customer must tick that the motorcycle matches. Nothing is deducted from stock, the order line is marked for staff, and cancelling it returns nothing. With stock entered, a listing sells from that stock first. Such listings are left out of the low-stock warnings. Migration `20261215190000_order_item_supplied_to_order` adds one column. Checked by ordering all 345 listings on a temporary database copy.

### Real orders (owner's choice, 2026-12-16)

Admin > Settings > Orders has a "Take real orders" switch (`StoreSetting.demoMode`). On: the checkout saves a real, unpaid order for the whole store, tells the customer that the store contacts them to confirm it and agree payment, and staff record paid or refunded on the order page. Off: the old demo checkout. The site takes no money either way. There is no email or message when an order arrives; it shows in Admin > Orders. Once switched on, the dashboard and customer totals leave out demo orders. It is on in the local copy; a release leaves the live site on the demo checkout until it is switched on there. Migration `20261216090000_payment_status_unpaid` adds one payment status. Checked in the browser on a temporary database copy: order, payment, cancellation and the switch.

### Known limits

- Search looks for the words exactly as typed: "ktm duke 390" and "fuelx" find the listing, "fuelx duke 390" does not.
- Evidence can be added but not edited or removed in admin.
- Two older stock faults found during this work were fixed separately: cancelling an order twice at the same moment returned the stock twice, and saving a product or variants form that was opened earlier overwrote newer stock.

## 14. Deployment (only after your approval)

1. Back up the live database: `pg_dump -Fc` on the direct connection.
2. Deploy. The build applies the migration before the new code goes live.
3. Run these against the live database. Each needs `--allow-remote`. Run each with `--dry-run` first; for command 4 the preview shows status counts only.
   1. `npx tsx scripts/powertronic/import.ts --backfill-evidence --allow-remote`
   2. `npx tsx --conditions=react-server scripts/powertronic/import.ts --sync-listings --allow-remote`
   3. `npx tsx scripts/catalogue-sync.ts --source race-dynamics --allow-remote`
   4. `npx tsx --conditions=react-server scripts/catalogue-sync.ts --source race-dynamics --import-ready --allow-remote`
   5. `npx tsx scripts/catalogue-sync.ts --fuelx-research data/fuelx-research.json --allow-remote`
   6. `npx tsx --conditions=react-server scripts/race-dynamics/apply-price-list.ts --approve --allow-remote` (enters and approves the owner-approved prices)
4. In Admin > Categories, switch on "ECU & Fuel Management".
5. In Admin > FuelX > Official images, record the photo permission, then press Upload for FuelX Lite and FuelX Pro+. The local uploads do not carry over to the live database.
6. Publish: `npx tsx --conditions=react-server scripts/race-dynamics/publish-ready.ts --expected 345 --allow-remote`. It must come after the photo upload, also corrects the "before you order" sentence in the listing texts, and publishes nothing if the number of ready listings is not 345.
7. Check the counts against sections 5, 6 and 8, then the store pages.
8. When contact details are set and the owner agrees, switch on "Take real orders" in Admin > Settings.

To go back: switch the category off first, then redeploy the previous version. The migration only adds to the database, so the old code keeps working. Restore the backup only if data is wrong.