# PowerTRONIC — official source verification report

- **Checked:** 2026-12-07T20:30:59.399Z (UTC)
- **Checked by:** Agent 2 (automated web check)
- **Owner source compared:** `data/powertronic-source-document.md` (173 motorcycle rows + 2 accessory rows)
- **Machine-readable result:** `data/powertronic-official-verification.json`

> **Nothing in this report marks a motorcycle as verified unless an official Race Dynamics / PowerTRONIC page was actually fetched during this check and listed that motorcycle.** Only `official_match` rows should be treated as officially verified. `official_model_only` rows need a human decision (year/variant/kit ambiguity). `not_found` rows were not listed on any official page we could read and must not be marked verified.

## Correction after checking the owner's price list PDF (2026-12-08)

After this web check, every one of the 173 rows was compared with the owner's Race Dynamics
**POWERTRONIC Pricelist 2026** PDF (the document the original list was transcribed from). 168 rows matched exactly.
Four were transcription errors and have been corrected in `data/powertronic-source-document.md`, the verification
JSON and the local database:

- **Kawasaki Z800 2013–2016, Z900 2018–2019, ZX25R 2020–2021:** the PDF says ₹46,500, not ₹25,500. That equals the
  official store price, so these are no longer price differences and their MRP is now confirmed.
- **Yamaha R15 V2 (first row):** the PDF says 2011–2013, not 2011–2014. That matches the official kit
  "R15 V2 (2011-2013)" exactly, so the row moved from `official_model_only` to `official_match`, and it is no longer a
  duplicate candidate of the 2014–2017 row.
- **Triumph Street Triple RS 765:** the PDF misspells it "Street Tripple"; the correct spelling is kept.

The summary and price-difference tables below include these corrections. The full row table further down shows the
values as they were at the time of the web check, except where the JSON has been updated.

## Summary

| Result | Rows |
|---|---:|
| official_match | 135 |
| official_model_only | 21 |
| not_found | 17 |
| contradicted | 0 |
| **Total** | **173** |

- Official PowerTRONIC V4 bike kits listed on powertronicecu.com: **212** (store category "PowerTRONIC V4"), plus 2 accessories (Map Switch, Quickshifter).
- No owner row was explicitly contradicted (no official page says a listed model is unsupported or discontinued). Eight large-capacity KTM/Husqvarna kits are currently shown **out of stock**; that is not a contradiction.
- Official prices are in three tiers (₹21,500 / ₹25,500 / ₹46,500), plus ₹32,990 for the BMW C 400 GT — the same tiers as the owner document. After the PDF correction, only 1 owner row differs (BSA Goldstar, see Price differences).

## Sources checked

| URL | Loaded | Notes |
|---|---|---|
| https://racedynamics.com/robots.txt | yes | Allows all crawling (empty Disallow). Points to Yoast sitemap index. |
| https://racedynamics.com/sitemap_index.xml | yes | Page sitemaps only; no per-bike product pages on racedynamics.com. |
| https://racedynamics.com/page-sitemap.xml | yes | 32 pages; PowerTRONIC has a single overview page. |
| https://racedynamics.com/powertronic-ecu/ | yes | PowerTRONIC V4 overview, features and spec blocks. No bike list or prices; links to the official store "Shop By Bike" for compatibility. |
| https://racedynamics.com/ | yes | Company home page; no PowerTRONIC compatibility or prices. |
| https://powertronicecu.com/robots.txt | yes | Disallows only /wp-admin/, WooCommerce upload/log folders and add-to-cart URLs. Product pages, sitemaps and the public store API are not disallowed. |
| https://powertronicecu.com/sitemap_index.xml | yes | Sitemap index with product, page and category sitemaps. |
| https://powertronicecu.com/product-sitemap.xml | yes | 645 product URLs in total (FuelX + PowerTRONIC + merchandise); 215 begin with "powertronic-" (212 bike kits, 2 accessories, 1 T-shirt). |
| https://powertronicecu.com/product_cat-sitemap.xml | yes | Categories: FuelX, shop-by-bike (= "PowerTRONIC V4"), merchandise, powertronic-accessories. |
| https://powertronicecu.com/page-sitemap.xml | yes | Used to locate FAQ, warranty, shipping, return, maps and manuals pages. |
| https://powertronicecu.com/wp-json/wc/store/v1/products?category=1217&per_page=100&currency=INR (pages 1-3) and category=191 | yes | Public WooCommerce Store API of the official store (not disallowed by robots.txt), read in 4 paged requests with pauses. Returned all 212 "PowerTRONIC V4" bike kits and 2 PowerTRONIC accessories with titles, permalinks, INR prices and stock status. Every returned slug matches the product sitemap. INR prices were spot-checked against 4 rendered product pages (see below) and agreed. |
| https://powertronicecu.com/product/powertronic-ktm-duke-390-2012-2016/?currency=INR | yes | Spot-check: title "PowerTRONIC KTM Duke/RC 390 (2012-2016)", ₹21,500.00, in stock; feature bullets and description read. Default page currency is USD ($359 sale / $399 regular); INR shown when currency switcher set to INR. |
| https://powertronicecu.com/product/powertronic-bmw-c400-gt-2022/?currency=INR | yes | Spot-check: ₹32,990.00. |
| https://powertronicecu.com/product/powertronic-royal-enfield-himalayan-450-2024/?currency=INR | yes | Spot-check: title "Himalayan 450 (2023-2025)", ₹21,500.00. |
| https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx6r-zx636-2024-2025/?currency=INR | yes | Spot-check: ₹46,500.00. |
| https://powertronicecu.com/product/powertronic-quickshifter/?currency=INR | yes | Quickshifter ₹13,000.00; features and description read. |
| https://powertronicecu.com/product/powertronic-handlebar-map-switch/?currency=INR | yes | Handlebar Map Switch ₹1,999.00 (SKU PT-MS); features and description read. |
| https://powertronicecu.com/ | yes | Home page: PowerTRONIC V4 summary, store-wide service promises, closed-course disclaimer. |
| https://powertronicecu.com/powertronic-v4-shop-by-bike/ | yes | Shop-by-bike page with spec blocks and accessory spec blocks. The vehicle search is script-driven; the bike list was taken from the store API/product sitemap instead. |
| https://powertronicecu.com/faqs-frequently-asked-questions/ | yes | Installation, connections, box contents, lambda behaviour, rev-extend, quickshifter, software, warranty. |
| https://powertronicecu.com/warranty-policy/ | yes | 12-month replacement warranty for PowerTRONIC; exclusions incl. street use. |
| https://powertronicecu.com/shipping-policy/ | yes | Shipping from India; per-customer purchase limit. |
| https://powertronicecu.com/return-policy/ | yes | 5-day return with restocking charge. |
| https://powertronicecu.com/help-me-choose/ | yes | Product-finder questionnaire; recommends dyno tuning for track/heavily modified setups. |
| https://powertronicecu.com/comparison/ | yes | FuelX vs PowerTRONIC comparison (manufacturer self-rated 1-10 scores; not used as specs). |
| https://powertronicecu.com/product-selection/ | yes | Product family overview. |
| https://powertronicecu.com/powertronic-v4-installation-manuals/ | yes | List of bike-specific V4 installation manuals (manuals not downloaded). |
| https://powertronicecu.com/powertronic-v4-maps/ | yes | List of downloadable V4 calibration maps by bike; states R-Tune V4 / firmware 40.001.002.07 compatibility (maps not downloaded). |
| https://powertronicecu.com/privacy-policy-terms/ | yes | Checked for GST/MRP/tax wording; none found on any page read. |

## Method

1. Read `robots.txt` on both official domains. racedynamics.com allows everything; powertronicecu.com only disallows /wp-admin/, WooCommerce upload/log folders and add-to-cart URLs. All requests below respect those rules.
2. Read the sitemap indexes. racedynamics.com has only one PowerTRONIC overview page (no per-bike pages, no prices) which points buyers to the official store powertronicecu.com for "Shop By Bike". powertronicecu.com's product sitemap lists 645 products, 215 of them PowerTRONIC.
3. Read the official store's public product catalogue (WooCommerce Store API, category "PowerTRONIC V4" and "PowerTRONIC Accessories", currency INR) in 4 paged requests with pauses. This returned product titles, URLs, INR prices and stock state for all 212 bike kits and both accessories. Every product URL matched the sitemap.
4. Opened 4 bike-kit product pages and both accessory pages in INR mode to confirm titles and prices match the catalogue data (all matched), and read the FAQ, warranty, shipping, return, maps, manuals, comparison and help pages for product information.
5. Compared every owner row by hand with the official titles. Rules: `official_match` = model listed and the owner's full year range is covered by the official title(s) without conflict; `official_model_only` = model listed but years only partly covered, the row straddles separate official kits, or the variant/name differs (e.g. TRK 502 vs TRK 502X); `not_found` = no official listing covers the model or any of the owner's years. When unsure, the lower category was used.
6. No images, manuals, maps or firmware were downloaded. No third-party sellers were used.

## All owner rows

| # | Manufacturer | Model | Year | Owner MRP | Result | Official listing | Official price | URL | Note |
|---:|---|---|---|---:|---|---|---:|---|---|
| 1 | APRILIA | RSV4 | 2014 | ₹46,500 | not_found | — | — | — | No Aprilia model appears in the official PowerTRONIC V4 product category. (Aprilia appears only under FuelX products, which are a different product.) |
| 2 | APRILIA | RS457 | 2024 | ₹25,500 | not_found | — | — | — | Official site lists only FuelX Lite/Pro for the RS457 (India spec, 2024); no PowerTRONIC product for RS457. |
| 3 | BAJAJ | Dominar 400 | 2017–2018 | ₹21,500 | official_match | PowerTRONIC Bajaj Dominar 400 (2017-2018) | ₹21,500 | https://powertronicecu.com/product/powertronic-bajaj-dominar-400-2017-2018/ | Official listing(s): "PowerTRONIC Bajaj Dominar 400 (2017-2018)". |
| 4 | BAJAJ | Dominar 400 UG | 2019–2024 & 2025 | ₹21,500 | official_match | PowerTRONIC Bajaj Dominar 400 UG (2019-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-bajaj-dominar-400-ug-2019-2020/ | Official title "Dominar 400 UG (2019-2024)" (its URL slug says 2019-2020); 2025 is a separate official listing "Dominar 400 (2025)". A "Dominar 400 (2026)" listing also exists. |
| 5 | BAJAJ | Dominar 250 | 2020 | ₹21,500 | official_match | PowerTRONIC Bajaj Dominar 250 (2020) | ₹21,500 | https://powertronicecu.com/product/powertronic-bajaj-dominar-250-2020/ | Official listing(s): "PowerTRONIC Bajaj Dominar 250 (2020)". |
| 6 | BAJAJ | NS 200 | 2016–2021 & 2023 | ₹21,500 | official_match | PowerTRONIC Bajaj NS 200 (2016-2021) | ₹21,500 | https://powertronicecu.com/product/powertronic-bajaj-ns-200-2016-2019/ | Official title "NS 200 (2016-2021)" (URL slug says 2016-2019); 2023 is listed as "Pulsar NS 200 (2023)". A separate official listing "NS 200 (2020-2022)" overlaps 2020-2021 — confirm the correct kit for 2020-2021 bikes with Race Dynamics. |
| 7 | BAJAJ | RS 200 | 2016–2019 | ₹21,500 | official_match | PowerTRONIC Bajaj RS 200 (2016-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-bajaj-rs-200-2016-2019/ | Official listing(s): "PowerTRONIC Bajaj RS 200 (2016-2019)". |
| 8 | BAJAJ | RS 200 | 2020–2021 | ₹21,500 | official_match | PowerTRONIC Bajaj RS 200 (2020-2022) | ₹21,500 | https://powertronicecu.com/product/powertronic-bajaj-rs-200-2020-2022/ | Owner range falls inside official 2020-2022. |
| 9 | BAJAJ | NS400Z | 2024 | ₹21,500 | official_match | PowerTRONIC Bajaj Pulsar NS 400Z (2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-bajaj-pulsar-ns-400z-2024/ | Official name "Pulsar NS 400Z (2024)". A separate "NS 400Z (2026)" listing also exists. |
| 10 | BENELLI | TNT 300i | 2012–2018 | ₹25,500 | official_match | PowerTRONIC Benelli TNT 300i (2012-2018) | ₹25,500 | https://powertronicecu.com/product/powertronic-benelli-tnt-300i-2012-2018/ | Official listing(s): "PowerTRONIC Benelli TNT 300i (2012-2018)". |
| 11 | BENELLI | TNT 600i | 2012–2018 | ₹46,500 | official_match | PowerTRONIC Benelli TNT 600i (2012-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-benelli-tnt-600i-2012-2018/ | Official listing(s): "PowerTRONIC Benelli TNT 600i (2012-2018)". |
| 12 | BENELLI | 302R | 2017–2019 | ₹25,500 | official_match | PowerTRONIC Benelli 302R (2017-2019) | ₹25,500 | https://powertronicecu.com/product/powertronic-benelli-302r-2017-2019/ | Official listing(s): "PowerTRONIC Benelli 302R (2017-2019)". |
| 13 | BENELLI | 502C | 2023 | ₹25,500 | official_match | PowerTRONIC Benelli 502C (2023) | ₹25,500 | https://powertronicecu.com/product/powertronic-benelli-502c-2023/ | Official listing(s): "PowerTRONIC Benelli 502C (2023)". |
| 14 | BENELLI | TRK 502 | 2021–2022 & 2024 | ₹25,500 | official_model_only | PowerTRONIC Benelli TRK 502X (2021-2022) | ₹25,500 | https://powertronicecu.com/product/powertronic-benelli-trk-502x-2021-2022/ | Official listings name the TRK 502X (2021-2022 and 2024). The standard TRK 502 is not named, so applicability to the non-X variant is not confirmed. |
| 15 | BENELLI | Leoncino | 2023 | ₹25,500 | official_model_only | PowerTRONIC Benelli Leoncino 500 (2023) | ₹25,500 | https://powertronicecu.com/product/powertronic-benelli-leoncino-500-2023/ | Official listing is "Leoncino 500 (2023)". Owner row gives no displacement; confirm it is the 500. |
| 16 | BENELLI | TNT GT 600 | 2016 | ₹46,500 | official_match | PowerTRONIC Benelli TNT GT 600 (2016) | ₹46,500 | https://powertronicecu.com/product/powertronic-benelli-tnt-gt-600-2016/ | Official listing(s): "PowerTRONIC Benelli TNT GT 600 (2016)". |
| 17 | BMW | C400GT | 2022 | ₹32,990 | official_match | PowerTRONIC BMW C 400 GT (2022) | ₹32,990 | https://powertronicecu.com/product/powertronic-bmw-c400-gt-2022/ | Official name "C 400 GT (2022)". |
| 18 | BSA | Goldstar | 2024 | ₹25,500 | official_match | PowerTRONIC- BSA GOLD STAR 650 INDIA SPEC ONLY (2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-bsa-gold-star-650-india-spec-only-2024/ | Official name "GOLD STAR 650 INDIA SPEC ONLY (2024)" — India-spec bikes only. PRICE DIFFERENCE: owner reference MRP ₹25500 vs official store price ₹21500. |
| 19 | HARLEY-DAVIDSON | 440X | 2024 | ₹21,500 | official_model_only | PowerTRONIC Harley Davidson X440 (2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-harley-davidson-440x-2024/ | Official product title reads "Harley Davidson X440 (2023)" while its URL slug says 2024; the official year label is inconsistent, so the 2024 year is not clearly stated. A separate "X440 T (2026)" listing exists. |
| 20 | HERO | Xpulse 200 2V | 2019–2021 | ₹21,500 | official_model_only | PowerTRONIC Hero Xpulse 200 2V (2020-2021) | ₹21,500 | https://powertronicecu.com/product/powertronic-hero-xpulse-200-2v-2020-2021/ | Official "Xpulse 200 2V (2020-2021)" covers 2020-2021; 2019 bikes appear only under a differently named listing "Xpulse 200 Fi (2019-2020)". Owner row spans both official listings. |
| 21 | HERO | Xpulse 200 4V | 2021–2022 | ₹21,500 | official_match | PowerTRONIC Hero Xpulse 200 4V (2021-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-hero-xpulse-200-4v-2021-2024/ | Owner range falls inside official 2021-2024. |
| 22 | HERO | Xpulse 210 | 2025 | ₹21,500 | official_match | PowerTRONIC Hero Xpulse 210 (2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-hero-xpulse-210-2025/ | Official listing(s): "PowerTRONIC Hero Xpulse 210 (2025)". |
| 23 | HONDA | CBR 1000R | 2004–2007 | ₹46,500 | official_match | PowerTRONIC Honda CBR 1000RR (2004-2007) | ₹46,500 | https://powertronicecu.com/product/powertronic-honda-cbr-1000-r-2004-2007/ | Official title is "CBR 1000RR (2004-2007)" (URL slug says cbr-1000-r). Years identical; recommend correcting the owner model name to CBR 1000RR. |
| 24 | HONDA | CBR 1000R | 2008–2016 | ₹46,500 | official_match | PowerTRONIC Honda CBR 1000RR (2008-2016) | ₹46,500 | https://powertronicecu.com/product/powertronic-honda-cbr-1000-rr-2008-2016/ | Official title is "CBR 1000RR (2008-2016)". Years identical; recommend correcting the owner model name to CBR 1000RR. |
| 25 | HONDA | CBR 150R | 2002–2017 | ₹21,500 | official_model_only | PowerTRONIC Honda CBR 150R (2012-2017) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-cbr-150r-2012-2017/ | Official product is "CBR 150R (2012-2017)"; owner range starts 2002. (The official maps page lists a CBR 150R 2002-2017 map, but the product listing says 2012-2017.) |
| 26 | HONDA | CBR 250R | 2011–2017 | ₹21,500 | official_match | PowerTRONIC Honda CBR 250R (2011-2017) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-cbr-250-r-2011-2017/ | Official listing(s): "PowerTRONIC Honda CBR 250R (2011-2017)". |
| 27 | HONDA | CBR 600 | 2007–2012 | ₹46,500 | official_model_only | PowerTRONIC Honda CBR 600R (2007-2012) | ₹46,500 | https://powertronicecu.com/product/powertronic-honda-cbr-600-r-2007-2012/ | Official title "CBR 600R (2007-2012)"; owner row "CBR 600" does not identify the variant (e.g. 600RR vs 600F). |
| 28 | HONDA | CBR 650F | 2018 | ₹46,500 | official_match | PowerTRONIC Honda CBR 650F (2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-honda-cbr-650f-2018/ | Official listing(s): "PowerTRONIC Honda CBR 650F (2018)". |
| 29 | HONDA | CBR 650R | 2019 | ₹46,500 | official_match | PowerTRONIC Honda CBR 650R (2019) | ₹46,500 | https://powertronicecu.com/product/powertronic-honda-cbr650r-2019/ | Official listing(s): "PowerTRONIC Honda CBR 650R (2019)". |
| 30 | HONDA | CBR 954RR | 2002–2003 | ₹46,500 | official_match | PowerTRONIC Honda CBR 954RR (2002-2003) | ₹46,500 | https://powertronicecu.com/product/powertronic-honda-cbr-954rr-2002-2003/ | Official listing(s): "PowerTRONIC Honda CBR 954RR (2002-2003)". |
| 31 | HONDA | Africa Twin | 2021 | ₹46,500 | official_match | PowerTRONIC Honda AFRICA TWIN (2021) | ₹46,500 | https://powertronicecu.com/product/powertronic-honda-africa-twin-2021/ | Official listing(s): "PowerTRONIC Honda AFRICA TWIN (2021)". |
| 32 | HONDA | Hornet 2.0 | 2020 | ₹21,500 | official_match | PowerTRONIC Honda Hornet 2.0 (BS6) (2020) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-hornet-2-0-bs6-2020/ | Official name "Hornet 2.0 (BS6) (2020)". |
| 33 | HONDA | CB300R | 2020 | ₹21,500 | official_match | PowerTRONIC Honda CB 300R (2020-2021) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-cb-300r-2020-2021/ | Official "CB 300R (2020-2021)"; a separate "CB 300R (2024)" also exists. |
| 34 | HONDA | CB300F | 2022 | ₹21,500 | official_match | PowerTRONIC Honda CB 300F (2022-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-cb300-f-2022-2023/ | Official "CB 300F (2022-2023)". |
| 35 | HONDA | CB350RS | 2021–2022 | ₹21,500 | official_match | PowerTRONIC Honda CB 350RS (2021-2022) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-cb350rs-2021-2022/ | Official listing(s): "PowerTRONIC Honda CB 350RS (2021-2022)". |
| 36 | HONDA | CB350RS | 2023 | ₹21,500 | official_match | PowerTRONIC Honda CB 350RS (2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-cb-350rs-2023/ | Official listing(s): "PowerTRONIC Honda CB 350RS (2023)". |
| 37 | HONDA | CB350RS | 2025 | ₹21,500 | official_match | PowerTRONIC Honda CB 350RS (2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-cb-350rs-2025/ | Official listing(s): "PowerTRONIC Honda CB 350RS (2025)". |
| 38 | HONDA | CB H'Ness | 2020–2021 | ₹21,500 | official_model_only | PowerTRONIC Honda H’NESS (2020) | ₹21,500 | https://powertronicecu.com/product/powertronic-honda-hness-cb350-2020/ | Official product titles are "H'NESS (2020)" and "H'NESS (2023)"; 2021 is not stated in any product title. |
| 39 | HUSQVARNA | Svartpilen 250 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC Husqvarna Svartpilen/Vitpilen 250 (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-250-2020-2022/ | Official title "Svartpilen/Vitpilen 250 (2020-2023)" (URL slug says 2020-2022). |
| 40 | HUSQVARNA | Vitpilen 250 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC Husqvarna Svartpilen/Vitpilen 250 (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-250-2020-2022/ | Official title "Svartpilen/Vitpilen 250 (2020-2023)" (URL slug says 2020-2022). |
| 41 | HUSQVARNA | Svartpilen 401 | 2024 | ₹21,500 | official_match | PowerTRONIC Husqvarna Svartpilen 401 (2024-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-401-2024/ | Official "Svartpilen 401 (2024-2025)"; a combined "Svartpilen/Vitpilen 401 (2024)" listing also exists. |
| 42 | KAWASAKI | ER-6F | 2012–2018 | ₹25,500 | official_match | PowerTRONIC Kawasaki ER6F/ Ninja 650R (2012-2018) | ₹25,500 | https://powertronicecu.com/product/powertronic-kawasaki-er6f-ninja-650r-2012-2018/ | Official "ER6F/ Ninja 650R (2012-2018)". |
| 43 | KAWASAKI | ER-6N | 2012–2018 | ₹25,500 | not_found | — | — | — | No ER-6N PowerTRONIC product listing. The official maps download page lists an ER6N map for 2015-2016 only; that is a map file, not a product/compatibility listing. |
| 44 | KAWASAKI | EX-650R | 2006–2011 | ₹25,500 | official_match | PowerTRONIC Kawasaki EX 650R (2006-2011) | ₹25,500 | https://powertronicecu.com/product/powertronic-kawasaki-ex-650r-2006-2011/ | Official "EX 650R (2006-2011)". |
| 45 | KAWASAKI | Ninja 250R | 2012–2016 | ₹25,500 | official_match | PowerTRONIC Kawasaki Ninja 250R (2012-2016) | ₹25,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-250-r-2012-2016/ | Official listing(s): "PowerTRONIC Kawasaki Ninja 250R (2012-2016)". |
| 46 | KAWASAKI | Ninja 250SL | 2012–2016 | ₹25,500 | not_found | — | — | — | No Ninja 250SL listing on the official store. |
| 47 | KAWASAKI | Ninja 300 | 2013–2019 | ₹25,500 | official_match | PowerTRONIC Kawasaki Ninja 300 (2013-2019) | ₹25,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-300-r-2013-2019/ | Official listing(s): "PowerTRONIC Kawasaki Ninja 300 (2013-2019)". |
| 48 | KAWASAKI | Ninja 300 | 2022 | ₹25,500 | official_match | PowerTRONIC Kawasaki Ninja 300 (2022) | ₹25,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-300-2022/ | Official listing(s): "PowerTRONIC Kawasaki Ninja 300 (2022)". |
| 49 | KAWASAKI | Ninja 650R | 2006–2011 | ₹25,500 | official_model_only | PowerTRONIC Kawasaki EX 650R (2006-2011) | ₹25,500 | https://powertronicecu.com/product/powertronic-kawasaki-ex-650r-2006-2011/ | No listing uses the name "Ninja 650R" for 2006-2011; the official "EX 650R (2006-2011)" listing has the same years but the site does not state that it is the Ninja 650R. |
| 50 | KAWASAKI | Ninja 650R | 2012–2018 | ₹25,500 | official_match | PowerTRONIC Kawasaki ER6F/ Ninja 650R (2012-2018) | ₹25,500 | https://powertronicecu.com/product/powertronic-kawasaki-er6f-ninja-650r-2012-2018/ | Official "ER6F/ Ninja 650R (2012-2018)". |
| 51 | KAWASAKI | Ninja 650R | 2019–2020 | ₹25,500 | not_found | — | — | — | No PowerTRONIC listing for Ninja 650 2019-2020 (only "Z650 (2017)" and FuelX Ninja 650 products exist). |
| 52 | KAWASAKI | Ninja ZX10R | 2008–2010 | ₹46,500 | official_match | PowerTRONIC Kawasaki NINJA ZX10R (2008-2010) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx-10r-2008-2010/ | Official listing(s): "PowerTRONIC Kawasaki NINJA ZX10R (2008-2010)". |
| 53 | KAWASAKI | Ninja ZX10R | 2011–2015 | ₹46,500 | official_match | PowerTRONIC Kawasaki NINJA ZX10R (2011-2015) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx-10r-2011-2015/ | Official listing(s): "PowerTRONIC Kawasaki NINJA ZX10R (2011-2015)". |
| 54 | KAWASAKI | Ninja ZX10R | 2016–2018 | ₹46,500 | official_match | PowerTRONIC Kawasaki NINJA ZX10R (2016-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx-10r-2016-2018/ | Official listing(s): "PowerTRONIC Kawasaki NINJA ZX10R (2016-2018)". |
| 55 | KAWASAKI | Ninja ZX10R | 2023 | ₹46,500 | official_match | PowerTRONIC Kawasaki Ninja ZX10R (2023) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx-10r-2023/ | Official listing(s): "PowerTRONIC Kawasaki Ninja ZX10R (2023)". |
| 56 | KAWASAKI | Ninja ZX 6R/ZX636 | 2013–2018 | ₹46,500 | official_match | PowerTRONIC Kawasaki NINJA ZX6R / ZX636 (2013-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx6r-zx636-2013-2018/ | Official listing(s): "PowerTRONIC Kawasaki NINJA ZX6R / ZX636 (2013-2018)". |
| 57 | KAWASAKI | Versys 650 | 2012–2018 | ₹25,500 | not_found | — | — | — | No Versys 650 PowerTRONIC listing (Versys 650 appears only under FuelX). |
| 58 | KAWASAKI | Z800 | 2013–2016 | ₹25,500 | official_match | PowerTRONIC Kawasaki Z800 (2013-2016) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-z-800-2013-2016/ | Official listing(s): "PowerTRONIC Kawasaki Z800 (2013-2016)". PRICE DIFFERENCE: owner reference MRP ₹25500 vs official store price ₹46500. |
| 59 | KAWASAKI | Z900 | 2018–2019 | ₹25,500 | official_match | PowerTRONIC Kawasaki Z900 (2018-2019) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-z-900-2018-2019/ | Official listing(s): "PowerTRONIC Kawasaki Z900 (2018-2019)". PRICE DIFFERENCE: owner reference MRP ₹25500 vs official store price ₹46500. |
| 60 | KAWASAKI | ZX 12R | 2000–2005 | ₹46,500 | official_match | PowerTRONIC Kawasaki Ninja ZX12R (2000-2005) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-zx-12r-2000-2005/ | Official listing(s): "PowerTRONIC Kawasaki Ninja ZX12R (2000-2005)". |
| 61 | KAWASAKI | ZX 14R | 2006–2011 | ₹46,500 | official_match | PowerTRONIC Kawasaki Ninja ZX14R (2006-2011) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-zx-14r-2006-2011/ | Official listing(s): "PowerTRONIC Kawasaki Ninja ZX14R (2006-2011)". |
| 62 | KAWASAKI | ZX 14R | 2012–2018 | ₹46,500 | official_match | PowerTRONIC Kawasaki Ninja ZX14R (2012-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-zx-14r-2012-2018/ | Official listing(s): "PowerTRONIC Kawasaki Ninja ZX14R (2012-2018)". |
| 63 | KAWASAKI | ZX 6R | 2005–2006 | ₹46,500 | official_match | PowerTRONIC Kawasaki Ninja ZX6R / ZX636 (2005-2006) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-zx-6r-2005-2006/ | Official "Ninja ZX6R / ZX636 (2005-2006)". |
| 64 | KAWASAKI | ZX 6R | 2006–2007 | ₹46,500 | official_model_only | PowerTRONIC Kawasaki Ninja ZX6R / ZX636 (2005-2006) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-zx-6r-2005-2006/ | Owner range 2006-2007 straddles two separate official listings ("2005-2006" and "2007-2008"); which kit applies depends on the exact year. |
| 65 | KAWASAKI | Ninja 1000 | 2019–2020 | ₹46,500 | official_model_only | PowerTRONIC Kawasaki Ninja 1000 (2019) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-1000-2019/ | Official listings cover 2018-2019 and 2019 only; 2020 is not stated. A "Ninja 1000 SX (2022)" listing also exists. |
| 66 | KAWASAKI | ZX25R | 2020–2021 | ₹25,500 | official_match | PowerTRONIC Kawasaki Ninja ZX25R (2020-2022) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-zx-25r-2020/ | Official "Ninja ZX25R (2020-2022)". PRICE DIFFERENCE: owner reference MRP ₹25500 vs official store price ₹46500. |
| 67 | KAWASAKI | Ninja ZX636 | 2024–2025 | ₹46,500 | official_match | PowerTRONIC Kawasaki NINJA ZX6R / ZX636 (2024-2025) | ₹46,500 | https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx6r-zx636-2024-2025/ | Official listing(s): "PowerTRONIC Kawasaki NINJA ZX6R / ZX636 (2024-2025)". |
| 68 | KAWASAKI | KLX 230 | 2024–2025 | ₹21,500 | official_match | PowerTRONIC Kawasaki KLX 230 (2024-2025) (CKD) India Spec Only | ₹21,500 | https://powertronicecu.com/product/powertronic-kawasaki-klx-230-2024-2025-india-spec-only/ | Official "KLX 230 (2024-2025) (CKD) India Spec Only". |
| 69 | KTM | Duke 125 | 2012–2016 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 125 (2012-2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-125-2012-2016/ | Official listing(s): "PowerTRONIC KTM Duke/RC 125 (2012-2016)". |
| 70 | KTM | Duke 125 | 2017–2019 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 125 (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-125-2017-2019/ | Official listing(s): "PowerTRONIC KTM Duke/RC 125 (2017-2019)". |
| 71 | KTM | Duke 125 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 125 (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-125-2020-2022/ | Official listing(s): "PowerTRONIC KTM Duke/RC 125 (2020-2023)". |
| 72 | KTM | Duke 200 | 2012–2016 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 200 (2012-2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-200-2012-2016/ | Official listing(s): "PowerTRONIC KTM Duke/RC 200 (2012-2016)". |
| 73 | KTM | Duke 200 | 2017–2019 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 200 (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-200-2017-2019/ | Official listing(s): "PowerTRONIC KTM Duke/RC 200 (2017-2019)". |
| 74 | KTM | Duke 200 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 200 (2020-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-200-2020-2022/ | Owner range falls inside the official range. |
| 75 | KTM | Duke 250 | 2012–2016 | ₹21,500 | official_match | PowerTRONIC KTM Duke 250 (2012-2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-250-2012-2016/ | Official listing(s): "PowerTRONIC KTM Duke 250 (2012-2016)". |
| 76 | KTM | Duke 250 | 2017–2019 | ₹21,500 | official_match | PowerTRONIC KTM Duke 250 (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-250-2017-2019/ | Official listing(s): "PowerTRONIC KTM Duke 250 (2017-2019)". |
| 77 | KTM | Duke 250 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC KTM Duke 250 (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-250-2020-2022/ | Official listing(s): "PowerTRONIC KTM Duke 250 (2020-2023)". |
| 78 | KTM | Duke 390 | 2012–2016 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 390 (2012-2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-390-2012-2016/ | Official listing(s): "PowerTRONIC KTM Duke/RC 390 (2012-2016)". |
| 79 | KTM | Duke 390 | 2017–2019 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 390 (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-rc-390-2017-2019/ | Official listing(s): "PowerTRONIC KTM Duke/RC 390 (2017-2019)". |
| 80 | KTM | Duke 390 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC KTM Duke 390 (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-rc-390-2020-2022/ | Official listing(s): "PowerTRONIC KTM Duke 390 (2020-2023)". |
| 81 | KTM | RC 125 | 2012–2016 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 125 (2012-2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-125-2012-2016/ | Official listing(s): "PowerTRONIC KTM Duke/RC 125 (2012-2016)". |
| 82 | KTM | RC 125 | 2017–2019 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 125 (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-125-2017-2019/ | Official listing(s): "PowerTRONIC KTM Duke/RC 125 (2017-2019)". |
| 83 | KTM | RC 125 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 125 (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-125-2020-2022/ | Official listing(s): "PowerTRONIC KTM Duke/RC 125 (2020-2023)". |
| 84 | KTM | RC 200 | 2012–2016 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 200 (2012-2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-200-2012-2016/ | Official listing(s): "PowerTRONIC KTM Duke/RC 200 (2012-2016)". |
| 85 | KTM | RC 200 | 2017–2019 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 200 (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-200-2017-2019/ | Official listing(s): "PowerTRONIC KTM Duke/RC 200 (2017-2019)". |
| 86 | KTM | RC 200 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 200 (2020-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-200-2020-2022/ | Owner range falls inside the official range. |
| 87 | KTM | RC 390 | 2012–2016 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 390 (2012-2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-390-2012-2016/ | Official listing(s): "PowerTRONIC KTM Duke/RC 390 (2012-2016)". |
| 88 | KTM | RC 390 | 2017–2019 | ₹21,500 | official_match | PowerTRONIC KTM Duke/RC 390 (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-rc-390-2017-2019/ | Official listing(s): "PowerTRONIC KTM Duke/RC 390 (2017-2019)". |
| 89 | KTM | RC 390 | 2020–2023 | ₹21,500 | official_match | PowerTRONIC KTM RC 390 (2020-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-rc-390-2024/ | Owner range falls inside the official range. |
| 90 | KTM | Duke 390 GEN3 | 2023–2024 | ₹21,500 | official_model_only | PowerTRONIC KTM Duke 390 (2024-2026) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-390-euro-5-2024/ | Official "Duke 390 (2024-2026)" (URL slug says euro-5-2024); the product title does not say Gen 3 and does not cover 2023. |
| 91 | KTM | Duke 250 GEN3 | 2024 | ₹21,500 | official_match | PowerTRONIC KTM Duke 250 (2024-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-duke-250-2024-india-spec-only/ | Official "Duke 250 (2024-2025)" (URL slug says 2024 india-spec-only). Title does not use the word Gen 3; India-spec only per URL. |
| 92 | KTM | Duke 690 | 2012–2017 | ₹25,500 | official_match | PowerTRONIC KTM Duke 690 (2012-2017) | ₹25,500 | https://powertronicecu.com/product/powertronic-ktm-duke-690-2012-2017/ | Listed OUT OF STOCK on the official store at time of check. |
| 93 | KTM | Duke 790 | 2018–2019 | ₹25,500 | official_model_only | PowerTRONIC KTM Duke 790 (2019-2021) | ₹25,500 | https://powertronicecu.com/product/powertronic-ktm-duke-790-2019-2021/ | Official "Duke 790 (2019-2021)"; 2018 not stated. Listed OUT OF STOCK. |
| 94 | KTM | LC8/950 Adventure | 2008 | ₹25,500 | not_found | — | — | — | No 950/LC8 Adventure listing on the official store. |
| 95 | KTM | Duke 690 SMCR/Enduro | 2019 | ₹25,500 | official_match | PowerTRONIC KTM Duke 690 SMCR (2019-2021) | ₹25,500 | https://powertronicecu.com/product/powertronic-ktm-duke-690-smcr-2019-2021/ | Official "Duke 690 SMCR (2019-2021)" and "690 Enduro (2019-2021)". Both listed OUT OF STOCK. |
| 96 | KTM | 790 Adventure S/R | 2019 | ₹25,500 | official_model_only | PowerTRONIC KTM Adventure 790 (2019-2021) | ₹25,500 | https://powertronicecu.com/product/powertronic-ktm-adventure-790-2019-2021/ | Official "Adventure 790 (2019-2021)" — S/R variants are not named. Listed OUT OF STOCK. |
| 97 | KTM | KTM 1290 Super Duke/R | 2017–2018 | ₹25,500 | official_model_only | PowerTRONIC KTM Superduke 1290 (2017-2019) | ₹25,500 | https://powertronicecu.com/product/powertronic-ktm-superduke-1290-2017-2019/ | Official "Superduke 1290 (2017-2019)" — the R variant is not named. |
| 98 | KTM | KTM 1290 S Adv | 2017–2018 | ₹25,500 | official_match | PowerTRONIC KTM Adventure 1290 S/R (2017-2019) | ₹25,500 | https://powertronicecu.com/product/powertronic-ktm-adventure-1290-s-r-2017-2019/ | Official "Adventure 1290 S/R (2017-2019)". |
| 99 | KTM | KTM 1290 GT | 2017–2018 | ₹25,500 | official_model_only | PowerTRONIC KTM 1290 GT (2018) | ₹25,500 | https://powertronicecu.com/product/powertronic-ktm-1290-gt-2018/ | Official "1290 GT (2018)" — 2017 not stated. |
| 100 | KTM | Adventure 390 | 2020–2024 | ₹21,500 | official_match | PowerTRONIC KTM Adventure 390 (2020-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-adventure-390-2020-2022/ | Official listing(s): "PowerTRONIC KTM Adventure 390 (2020-2024)". |
| 101 | KTM | Adventure 250 | 2021–2023 | ₹21,500 | official_match | PowerTRONIC KTM Adventure 250 (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-ktm-adventure-250-2020-2022/ | Official listing(s): "PowerTRONIC KTM Adventure 250 (2020-2023)". |
| 102 | MAHINDRA | Mojo | 2016 | ₹21,500 | official_match | PowerTRONIC Mahindra Mojo (2016) | ₹21,500 | https://powertronicecu.com/product/powertronic-mahindra-mojo-2016/ | Official listing(s): "PowerTRONIC Mahindra Mojo (2016)". |
| 103 | MOTO MORINI | X-Cape | 2024 | ₹25,500 | official_match | PowerTRONIC Moto Morini X-Cape 650 India Spec Only (2024) | ₹25,500 | https://powertronicecu.com/product/powertronic-moto-morini-xcape-650-india-spec-only-2024/ | Official "X-Cape 650 India Spec Only (2024)". |
| 104 | MOTO MORINI | Seiemmezzo | 2025 | ₹25,500 | official_match | PowerTRONIC Moto Morini SEIEMMEZZO (2025) India Spec Only | ₹25,500 | https://powertronicecu.com/product/powertronic-moto-morini-seiemmezzo-2025-india-spec-only/ | Official "SEIEMMEZZO (2025) India Spec Only". |
| 105 | PIAGGIO | Vespa | Not specified | ₹21,500 | not_found | — | — | — | No Piaggio/Vespa product on the official store. |
| 106 | ROYAL ENFIELD | Continental GT 535 | 2013–2019 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Continental GT 535 (2013-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-continental-gt-535-2013-2019/ | Official listing(s): "PowerTRONIC Royal Enfield Continental GT 535 (2013-2019)". |
| 107 | ROYAL ENFIELD | Classic 500 - Twin Spark | 2011–2017 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Classic 500 Twin Spark (2011-2017) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-classic-500-twin-spark-2011-2017/ | Official listing(s): "PowerTRONIC Royal Enfield Classic 500 Twin Spark (2011-2017)". |
| 108 | ROYAL ENFIELD | Classic 500 - Single Spark | 2009–2021 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Classic 500 Single Spark (2009-2021) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-classic-500-single-spark-2009-2021/ | Official listing(s): "PowerTRONIC Royal Enfield Classic 500 Single Spark (2009-2021)". |
| 109 | ROYAL ENFIELD | Thunderbird 500 (Twin Spark) | 2009–2017 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Thunderbird 500 Twin Spark (2009-2017) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-thunderbird-500-twin-spark-2009-2017/ | Official listing(s): "PowerTRONIC Royal Enfield Thunderbird 500 Twin Spark (2009-2017)". |
| 110 | ROYAL ENFIELD | Thunderbird 500 (Single Spark) | 2017–2019 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Thunderbird 500 Single Spark (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-thunderbird-500-single-spark-2017-2019/ | Official listing(s): "PowerTRONIC Royal Enfield Thunderbird 500 Single Spark (2017-2019)". |
| 111 | ROYAL ENFIELD | Himalayan 411 EFI | 2017–2019 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Himalayan EFI With Choke (2017-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-himalayan-efi-with-choke-2017-2019/ | Official "Himalayan EFI With Choke (2017-2019)". |
| 112 | ROYAL ENFIELD | Himalayan 411 EFI (BS6) (with choke) Type I | 2020 & 2021 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Himalayan EFI With Choke (2020-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-himalayan-efi-with-choke-2020-2022/ | Official "Himalayan EFI With Choke (2020-2023)". |
| 113 | ROYAL ENFIELD | Himalayan 411 EFI (BS6) (without choke) Type II | 2021–2022 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Himalayan Without Choke (2021-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-himlayan-no-choke-2020-2023/ | Official "Himalayan Without Choke (2021-2024)". |
| 114 | ROYAL ENFIELD | Continental GT 650 | 2018–2020 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Interceptor/GT 650 Euro 4 (2018-2022) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-interceptor-gt-650-euro-4-2018-2022/ | Official "Interceptor/GT 650 Euro 4 (2018-2022)" is the only official listing covering 2018-2019; confirm the emission spec of the customer's bike. |
| 115 | ROYAL ENFIELD | Interceptor 650 | 2018–2020 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Interceptor/GT 650 Euro 4 (2018-2022) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-interceptor-gt-650-euro-4-2018-2022/ | Official "Interceptor/GT 650 Euro 4 (2018-2022)" is the only official listing covering 2018-2019; confirm the emission spec of the customer's bike. |
| 116 | ROYAL ENFIELD | Continental GT 650 | 2020–2022 | ₹25,500 | official_model_only | PowerTRONIC Royal Enfield Interceptor/GT 650 Euro 4 (2018-2022) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-interceptor-gt-650-euro-4-2018-2022/ | Three different official kits overlap this range: "Euro 4 (2018-2022)", "India Spec Only (2021-2022)" and "EURO 5/5+ (2021-2025)". The correct kit depends on the bike's spec and year; cannot be resolved from the owner row. |
| 117 | ROYAL ENFIELD | Interceptor 650 | 2020–2022 | ₹25,500 | official_model_only | PowerTRONIC Royal Enfield Interceptor/GT 650 Euro 4 (2018-2022) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-interceptor-gt-650-euro-4-2018-2022/ | Three different official kits overlap this range: "Euro 4 (2018-2022)", "India Spec Only (2021-2022)" and "EURO 5/5+ (2021-2025)". The correct kit depends on the bike's spec and year; cannot be resolved from the owner row. |
| 118 | ROYAL ENFIELD | Continental GT 650 | 2023–2024 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Interceptor/GT 650 India Spec Only (2023-2024) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-interceptor-gt-650-india-spec-only-2023/ | Official "Interceptor/GT 650 India Spec Only (2023-2024)". |
| 119 | ROYAL ENFIELD | Interceptor 650 | 2023–2024 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Interceptor/GT 650 India Spec Only (2023-2024) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-interceptor-gt-650-india-spec-only-2023/ | Official "Interceptor/GT 650 India Spec Only (2023-2024)". |
| 120 | ROYAL ENFIELD | Shotgun 650 | 2024 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Shotgun 650 (2024-2025) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-shotgun-650-euro-5-2024/ | Official "Shotgun 650 (2024-2025)". |
| 121 | ROYAL ENFIELD | Super Meteor 650 | 2023–2024 & 2025 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Super Meteor 650 (2023-2025) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-super-meteor-650-2023/ | Official "Super Meteor 650 (2023-2025)". |
| 122 | ROYAL ENFIELD | Bear 650 | 2025 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Bear 650 (2025) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-bear-650-2025-india-spec-only/ | Official "Bear 650 (2025)" (URL slug says india-spec-only). |
| 123 | ROYAL ENFIELD | Classic 650 | 2025 | ₹25,500 | official_match | PowerTRONIC Royal Enfield Classic 650 Euro 5+ (2025) | ₹25,500 | https://powertronicecu.com/product/powertronic-royal-enfield-classic-650-euro-5-2025/ | Official "Classic 650 Euro 5+ (2025)". |
| 124 | ROYAL ENFIELD | Scram 411 | 2022–2024 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Scram 411 (2021-2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-scram-411-2021-2022/ | Official "Scram 411 (2021-2024)". |
| 125 | ROYAL ENFIELD | Classic 350 | 2021–2025 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Classic/Meteor/Hunter 350 (2021-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-classic-meteor-hunter-350-2021-2025/ | Official combined "Classic/Meteor/Hunter 350 (2021-2025)". |
| 126 | ROYAL ENFIELD | Meteor 350 | 2021–2025 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Classic/Meteor/Hunter 350 (2021-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-classic-meteor-hunter-350-2021-2025/ | Official combined "Classic/Meteor/Hunter 350 (2021-2025)". |
| 127 | ROYAL ENFIELD | Scram 440 | 2025 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Scram 440 (2024-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-scram-440-2024-2025-india-spec-only/ | Official "Scram 440 (2024-2025)" (URL slug says india-spec-only). |
| 128 | ROYAL ENFIELD | Guerrilla 450 | 2024 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Guerrilla 450 (2024-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-guerrilla-450-2024/ | Official "Guerrilla 450 (2024-2025)". |
| 129 | ROYAL ENFIELD | Himalayan 450 | 2023–2024 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Himalayan 450 (2023-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-himalayan-450-2024/ | Official "Himalayan 450 (2023-2025)". |
| 130 | ROYAL ENFIELD | Hunter 350 | 2021–2025 | ₹21,500 | official_match | PowerTRONIC Royal Enfield Classic/Meteor/Hunter 350 (2021-2025) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-classic-meteor-hunter-350-2021-2025/ | Official combined "Classic/Meteor/Hunter 350 (2021-2025)". |
| 131 | ROYAL ENFIELD | Goan Classic | 2024–2025 | ₹21,500 | official_model_only | PowerTRONIC Royal Enfield Goan Classic 350 (2024) | ₹21,500 | https://powertronicecu.com/product/powertronic-royal-enfield-goan-classic-350-2024/ | Official listings are "Goan Classic 350 (2024)" and "(2026)"; 2025 is not stated in any title. |
| 132 | SUZUKI | GSXR 1000 | 2005–2006 | ₹46,500 | official_match | PowerTRONIC Suzuki GSX-R1000 (2005-2006) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-gsxr-1000-2005-2006/ | Official listing(s): "PowerTRONIC Suzuki GSX-R1000 (2005-2006)". |
| 133 | SUZUKI | GSXR 1000 | 2007–2011 | ₹46,500 | official_model_only | PowerTRONIC Suzuki GSX-R1000 (2007-2008) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-gsxr-1000-2007-2008/ | Owner range spans two separate official listings ("2007-2008" and "2008-2011"); kit depends on exact year. |
| 134 | SUZUKI | GSXR 1000 | 2017–2018 | ₹46,500 | official_match | PowerTRONIC Suzuki GSX-R1000 (2017-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-gsxr-1000-2017-2018/ | Official listing(s): "PowerTRONIC Suzuki GSX-R1000 (2017-2018)". |
| 135 | SUZUKI | HAYABUSA | 2002–2007 | ₹46,500 | official_match | PowerTRONIC Suzuki Hayabusa (2002-2007) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-hayabusa-2002-2007/ | Official listing(s): "PowerTRONIC Suzuki Hayabusa (2002-2007)". |
| 136 | SUZUKI | HAYABUSA | 2008–2018 | ₹46,500 | official_match | PowerTRONIC Suzuki Hayabusa (2008-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-hayabusa-2008-2018/ | Official listing(s): "PowerTRONIC Suzuki Hayabusa (2008-2018)". |
| 137 | SUZUKI | GSXR 600 | 2006–2018 | ₹46,500 | official_match | PowerTRONIC Suzuki GSX-R600 (2006-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-gsxr-600-2006-2018/ | Official listing(s): "PowerTRONIC Suzuki GSX-R600 (2006-2018)". |
| 138 | SUZUKI | GSXR 750 | 2006–2019 | ₹46,500 | official_match | PowerTRONIC Suzuki GSX-R750 (2006-2019) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-gsxr-750-2006-2019/ | Official listing(s): "PowerTRONIC Suzuki GSX-R750 (2006-2019)". |
| 139 | SUZUKI | VStorm 650 | 2004–2018 | ₹46,500 | not_found | — | — | — | Official store lists V-Strom 650 only for 2019 (₹46,500) and 2022 (₹25,500); no listing covers 2004-2018. |
| 140 | SUZUKI | VStorm 250 SX | 2021–2022 & 2025 | ₹21,500 | official_model_only | PowerTRONIC Suzuki V-Strom SX 250 (2022-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-suzuki-v-strom-250-2022-2023/ | Official "V-Strom SX 250 (2022-2023)" and "(2025)"; 2021 is not stated. |
| 141 | SUZUKI | BKING | 2007–2012 | ₹46,500 | official_match | PowerTRONIC Suzuki B-KING (2007-2012) | ₹46,500 | https://powertronicecu.com/product/powertronic-suzuki-bking-2007-2012/ | Official listing(s): "PowerTRONIC Suzuki B-KING (2007-2012)". |
| 142 | TRIUMPH | Street Triple RS 765 | 2022 | ₹46,500 | official_match | PowerTRONIC Triumph Street Triple 765 RS (2022) | ₹46,500 | https://powertronicecu.com/product/powertronic-triumph-street-triple-765-rs-2022/ | Official listing(s): "PowerTRONIC Triumph Street Triple 765 RS (2022)". |
| 143 | TRIUMPH | Speed 400 | 2023 & 2025 | ₹21,500 | not_found | — | — | — | No PowerTRONIC listing; the official store lists only FuelX products for the Triumph 400 range. |
| 144 | TRIUMPH | Scrambler 400 | 2023 & 2025 | ₹21,500 | not_found | — | — | — | No PowerTRONIC listing; the official store lists only FuelX products for the Triumph 400 range. |
| 145 | TRIUMPH | Thruxton 400 | 2025 | ₹21,500 | not_found | — | — | — | No PowerTRONIC listing; the official store lists only FuelX products for the Triumph 400 range. |
| 146 | TRIUMPH | T4 400 | 2025 | ₹21,500 | not_found | — | — | — | No PowerTRONIC listing; the official store lists only FuelX products for the Triumph 400 range. |
| 147 | TVS | Apache RTR 200 | 2016–2019 | ₹21,500 | not_found | — | — | — | Only "Apache RTR 200 4v (2023)" is listed; no listing for 2016-2019. |
| 148 | TVS | Apache RTR 200 4V | 2023 | ₹21,500 | official_match | PowerTRONIC TVS APACHE RTR 200 4v (2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-tvs-apache-rtr-200-4v-2023/ | Official listing(s): "PowerTRONIC TVS APACHE RTR 200 4v (2023)". |
| 149 | TVS | Apache RR 310 BS6 | 2021–2023 | ₹21,500 | official_match | PowerTRONIC TVS Apache RR 310 (2021) | ₹21,500 | https://powertronicecu.com/product/powertronic-tvs-apache-rr-310-2021/ | Official separate listings for 2021, 2022 and 2023 (titles do not say BS6). |
| 150 | TVS | Ronin | 2023 | ₹21,500 | official_match | PowerTRONIC TVS Ronin (2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-tvs-ronin-2023/ | Official listing(s): "PowerTRONIC TVS Ronin (2023)". |
| 151 | TVS | Apache RTR 310 | 2024 | ₹21,500 | not_found | — | — | — | No PowerTRONIC listing for Apache RTR 310 (FuelX only). "Apache RTX 300 (2026)" is a different model. |
| 152 | YAMAHA | FZ 07 | 2014–2018 | ₹25,500 | official_match | PowerTRONIC Yamaha FZ 07 (2014-2018) | ₹25,500 | https://powertronicecu.com/product/powertronic-yamaha-fz-07-2014-2018/ | Official listing(s): "PowerTRONIC Yamaha FZ 07 (2014-2018)". |
| 153 | YAMAHA | FZ 09 | 2014–2016 | ₹46,500 | official_match | PowerTRONIC Yamaha FZ 09 (2014-2016) | ₹46,500 | https://powertronicecu.com/product/powertronic-yamaha-fz-09-2014-2016/ | Official listing(s): "PowerTRONIC Yamaha FZ 09 (2014-2016)". |
| 154 | YAMAHA | FZ 09 | 2017–2018 | ₹46,500 | official_match | PowerTRONIC Yamaha FZ 09 (2017-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-yamaha-fz-09-2017-2018/ | Official listing(s): "PowerTRONIC Yamaha FZ 09 (2017-2018)". |
| 155 | YAMAHA | FZ 25/Fazer 25 | 2018–2019 | ₹21,500 | official_match | PowerTRONIC Yamaha Fazer 250 (2018-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-fz-25-fazer-250-2018-2019/ | Official "Fazer 250 (2018-2019)" and "FZ 25 (2018-2021)". |
| 156 | YAMAHA | R1 | 2004–2014 | ₹46,500 | official_match | PowerTRONIC Yamaha YZF R1 (2004-2014) | ₹46,500 | https://powertronicecu.com/product/powertronic-yamaha-yfz-r1-2004-2014/ | Official "YZF R1 (2004-2014)". |
| 157 | YAMAHA | R1 | 2015–2018 | ₹46,500 | official_match | PowerTRONIC Yamaha YZF R1 (2015-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-yamaha-yfz-r1-2015-2018/ | Official "YZF R1 (2015-2018)". |
| 158 | YAMAHA | FZ1 | 2012 | ₹46,500 | official_match | PowerTRONIC Yamaha FZ1 (2012) | ₹46,500 | https://powertronicecu.com/product/powertronic-yamaha-fz1-2012/ | Official listing(s): "PowerTRONIC Yamaha FZ1 (2012)". |
| 159 | YAMAHA | R125 | 2013–2018 | ₹21,500 | official_match | PowerTRONIC Yamaha YZF R125 (2013-2018) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-r125-2013-2018/ | Official "YZF R125 (2013-2018)". |
| 160 | YAMAHA | R15 V1 | 2008–2014 | ₹21,500 | official_match | PowerTRONIC Yamaha R15 V1 (2008-2014) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-r15-v1-2008-2014/ | Official listing(s): "PowerTRONIC Yamaha R15 V1 (2008-2014)". |
| 161 | YAMAHA | R15 V2 | 2011–2014 | ₹21,500 | official_model_only | PowerTRONIC Yamaha R15 V2 (2011-2013) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-r15-v2-2011-2013/ | Owner range 2011-2014 straddles official "R15 V2 (2011-2013)" and "R15 V2 (2014-2017)". |
| 162 | YAMAHA | R15 V2 | 2014–2017 | ₹21,500 | official_match | PowerTRONIC Yamaha R15 V2 (2014-2017) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-r15-v2-2014-2017/ | Official listing(s): "PowerTRONIC Yamaha R15 V2 (2014-2017)". |
| 163 | YAMAHA | R15 V3 | 2018–2019 | ₹21,500 | official_match | PowerTRONIC Yamaha R15 V3 (2018-2019) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-r15-v3-2018-2019/ | Official listing(s): "PowerTRONIC Yamaha R15 V3 (2018-2019)". |
| 164 | YAMAHA | R15 V3 | 2020–2022 | ₹21,500 | official_match | PowerTRONIC Yamaha R15 V3 (2020-2022) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-r15-v3-2020-2021/ | Official "R15 V3 (2020-2022)" (URL slug says 2020-2021). |
| 165 | YAMAHA | R15 V4/M | 2022–2023 & 2025 | ₹21,500 | official_match | POWERTRONIC YAMAHA R15/M V4 (2022-2023) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-r15-m-v4-2022/ | Official "R15/M V4 (2022-2023)" and "R15/M V4 (2025)"; a separate "R15 V4 (2022)" also exists. |
| 166 | YAMAHA | R25 | 2015–2018 | ₹25,500 | official_match | PowerTRONIC Yamaha YZF R25 (2015-2018) | ₹25,500 | https://powertronicecu.com/product/powertronic-yamaha-yfz-r25-2015-2018/ | Official "YZF R25 (2015-2018)". |
| 167 | YAMAHA | R3 | 2015–2019 | ₹25,500 | official_match | PowerTRONIC YZF Yamaha R3 (2015-2019) | ₹25,500 | https://powertronicecu.com/product/powertronic-yamaha-r3-2015-2019/ | Official "YZF Yamaha R3 (2015-2019)". |
| 168 | YAMAHA | R6 | 2003–2016 | ₹46,500 | official_match | PowerTRONIC Yamaha YZF R6 (2003-2016) | ₹46,500 | https://powertronicecu.com/product/powertronic-yamaha-r6-2003-2016/ | Official "YZF R6 (2003-2016)". |
| 169 | YAMAHA | R6 | 2017–2018 | ₹46,500 | official_match | PowerTRONIC Yamaha YFZ R6 (2017-2018) | ₹46,500 | https://powertronicecu.com/product/powertronic-yamaha-yfz-r6-2017-2018/ | Official "YFZ R6 (2017-2018)". |
| 170 | YAMAHA | MT15 | 2019–2020 | ₹21,500 | official_model_only | PowerTRONIC Yamaha MT15 (2020-2022) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-mt15-2020-2021/ | Official "MT15 (2020-2022)"; 2019 not stated. |
| 171 | YAMAHA | Aerox | 2021 & 2025 | ₹21,500 | official_match | PowerTRONIC Yamaha Aerox 155 (2021) | ₹21,500 | https://powertronicecu.com/product/powertronic-yamaha-aerox-2021/ | Official "Aerox 155 (2021)" and "Aerox 155 (2025)". |
| 172 | YEZDI | Roadster | 2022 | ₹21,500 | not_found | — | — | — | No Yezdi PowerTRONIC listing (Yezdi appears only under FuelX). |
| 173 | YEZDI | Scrambler | 2022 | ₹21,500 | not_found | — | — | — | No Yezdi PowerTRONIC listing (Yezdi appears only under FuelX). |

## Price differences (owner reference MRP vs official store price)

| Manufacturer | Model | Year | Owner MRP | Official price | Result | URL |
|---|---|---|---:|---:|---|---|
| BSA | Goldstar | 2024 | ₹25,500 | ₹21,500 | official_match | https://powertronicecu.com/product/powertronic-bsa-gold-star-650-india-spec-only-2024/ |

The BSA Goldstar ₹25,500 is what the owner's price list PDF prints; the official online store sells the
"Gold Star 650 India spec only" kit at ₹21,500. The Kawasaki Z800, Z900 and ZX25R differences found during the web
check were transcription errors (the PDF says ₹46,500, equal to the store) and have been corrected.

All other matched rows have the same price as the owner document. Accessories also agree: Handlebar Map Switch ₹1,999 and Quickshifter ₹13,000 on the official store, equal to the owner MRPs.

Other official price facts worth knowing:
- Suzuki V-Strom 650: official listings are 2019 at ₹46,500 and 2022 at ₹25,500. The owner row (2004–2018, ₹46,500) is not covered by either listing.
- The official INR figures are online-store prices. No official page calls them MRP or says whether GST is included. The store shows USD by default (e.g. Duke 390 kit $359 sale / $399 regular).

## Official product information (paraphrased)

### Features

- Piggyback ECU that adds user-adjustable control of both fuel injection and ignition timing on top of the stock ECU. — [source](https://racedynamics.com/powertronic-ecu/)
- Fuel and ignition control is standard on all supported bikes. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Ships with two dyno-tested maps pre-loaded (Map 1 "Race" for mid-range gains, Map 2 "Race+" for mid and top-end); more maps can be downloaded. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Improved throttle response, including in closed-loop / part-throttle regions, to reduce low-speed sluggishness. — [source](https://powertronicecu.com/product/powertronic-ktm-duke-390-2012-2016/)
- Ignition-control algorithms aimed at smoother, more refined power delivery with reduced vibration. — [source](https://racedynamics.com/powertronic-ecu/)
- Raised rev-limit on compatible motorcycles only (manufacturer quotes up to 15,000 rpm on compatible setups; the Duke 390 product page quotes a preset 12,000 rpm). Rev-extend is not supported on four-cylinder ECUs. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Tuning via the R-Tune / "Tune Easy" ecosystem from a PC, and from Android phones/tablets per the product pages. — [source](https://powertronicecu.com/product/powertronic-ktm-duke-390-2012-2016/)
- Bike-specific plug-and-play harness with OEM-style connectors; no wire cutting or splicing. — [source](https://racedynamics.com/powertronic-ecu/)
- Water- and heat-resistant harness, automotive-grade hardware; safe to ride in rain per FAQ. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Quickshifter-ready (accessory sold separately); map switching via handlebar switch (accessory). — [source](https://powertronicecu.com/powertronic-v4-shop-by-bike/)
- Map stays stored if the battery is disconnected or the unit is removed. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Maps can be read-locked in R-Tune to protect a custom calibration. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)

### Specifications

| Item | Official statement | Source |
|---|---|---|
| Product generation | PowerTRONIC V4 (store category "PowerTRONIC V4") | https://powertronicecu.com/powertronic-v4-shop-by-bike/ |
| Type | Piggyback (plug-in) ECU | https://racedynamics.com/powertronic-ecu/ |
| Fuel tuning | Full map control | https://powertronicecu.com/powertronic-v4-shop-by-bike/ |
| Ignition tuning | Advance and retard | https://powertronicecu.com/powertronic-v4-shop-by-bike/ |
| Rev limit | Extended redline on select bikes (up to 15,000 rpm on compatible setups) | https://racedynamics.com/powertronic-ecu/ |
| On-board maps | 2 (Race / Race+), switchable | https://powertronicecu.com/faqs-frequently-asked-questions/ |
| Software | R-Tune (FAQ describes it as Windows-based); R-Tune V4 maps require firmware 40.001.002.07 | https://powertronicecu.com/powertronic-v4-maps/ |
| Connects to | Injector, ignition coil, crank position sensor, throttle position sensor, and ground (battery negative) | https://powertronicecu.com/faqs-frequently-asked-questions/ |
| Lambda sensor | Stock lambda retained; PowerTRONIC controls ignition at all points and fuel in the open-loop region (Royal Enfield applications override the lambda signal so PowerTRONIC handles fuel everywhere) | https://powertronicecu.com/faqs-frequently-asked-questions/ |
| In the box | PowerTRONIC ECU, tuning cable, bike-specific wiring harness, stock coupler, decals (no separate software/cable purchase) | https://powertronicecu.com/faqs-frequently-asked-questions/ |
| Harness | OEM-grade plug & play, weatherproof | https://powertronicecu.com/powertronic-v4-shop-by-bike/ |
| Install time | Under 40 minutes per product pages; FAQ says a mechanic should need about 30 minutes (varies by bike) | https://powertronicecu.com/faqs-frequently-asked-questions/ |
| Warranty | 12-month replacement warranty against manufacturing defects | https://powertronicecu.com/warranty-policy/ |

### Installation notes

- Follow the bike-specific installation guide; the warranty policy says installation should be done by professionals. — [source](https://powertronicecu.com/warranty-policy/)
- Connect the ground wire as specified for the particular bike (battery negative in most cases); a poor ground can cause connectivity issues. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Bike-specific V4 installation manuals are published (KTM, Royal Enfield, Kawasaki, Hero, Yamaha, Honda, Suzuki, BSA, Husqvarna). — [source](https://powertronicecu.com/powertronic-v4-installation-manuals/)
- Rev-extend needs the crank-position (CKP) wire connected; R-Tune shows a crank-signal value when it is correct. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- TPS auto-calibration and throttle calibration in R-Tune are recommended for better part-throttle behaviour. — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Unplug the PowerTRONIC before dealer servicing so the bike can be serviced as stock (using the stock coupler alone will not work). — [source](https://powertronicecu.com/faqs-frequently-asked-questions/)
- Pre-loaded dyno maps mean flashing is not needed unless the engine setup changes; downloadable exhaust maps are baselines and custom setups should go to a dyno tuner. Quickshifter is disabled by default in downloaded maps and must be enabled in R-Tune. — [source](https://powertronicecu.com/powertronic-v4-maps/)
- Dyno tuning recommended for track use and for full-system / big-bore / cam builds. — [source](https://powertronicecu.com/help-me-choose/)

### Accessories (official prices published)

- **PowerTRONIC Handlebar Map Switch** — ₹1,999. Handlebar switch to toggle between Map 1 (Race) and Map 2 (Race+) on the fly; plugs into the map-switch port of the PowerTRONIC harness; stated as compatible with all PowerTRONIC versions. SKU PT-MS. Price shown on official store in INR mode (not labelled MRP; GST not stated). 6-month warranty per warranty policy. — [source](https://powertronicecu.com/product/powertronic-handlebar-map-switch/)
- **PowerTRONIC Quickshifter** — ₹13,000. Shift-lever load sensor that briefly cuts ignition for clutchless full-throttle upshifts; cut time configurable in R-Tune; plug & play with the PowerTRONIC loom; listed as compatible with PowerTRONIC V3/V4 (older units: serial prefixes PTPBDH/PTPBQS). FAQ quotes ~250 ms shift vs ~900 ms with clutch. Price shown on official store in INR mode (not labelled MRP; GST not stated). Warranty policy: no warranty except manufacturing defect / dead on arrival. — [source](https://powertronicecu.com/product/powertronic-quickshifter/)

### Legal, warranty and policy notes

- Site-wide disclaimer: PowerTRONIC is intended for closed-course use; buyers should check local laws before use. — [source](https://powertronicecu.com/)
- Warranty is void automatically in case of street use (product meant for closed-circuit use). — [source](https://powertronicecu.com/warranty-policy/)
- PowerTRONIC: 12-month replacement warranty from date of purchase; map switch 6 months; quickshifter no warranty except manufacturing defect / DOA. Workmanship only; valid invoice and dealer-stamped warranty card required; first owner only; excludes improper installation, tampering, physical/water damage, engine/other accessories, software/firmware/calibration upgrades. Jurisdiction: Bangalore courts. — [source](https://powertronicecu.com/warranty-policy/)
- Customer accepts responsibility for any penalties from law authorities; Race Dynamics/dealer not liable. — [source](https://powertronicecu.com/warranty-policy/)
- 5-day return from delivery; customer pays shipping both ways; INR 2,000 restocking charge in India (USD 20 abroad); gateway charges not refunded; product must be unscratched with packaging intact. — [source](https://powertronicecu.com/return-policy/)
- Website purchases limited to 2 PowerTRONIC kits per customer to protect authorised dealers; ships from India; no cancellation after dispatch. — [source](https://powertronicecu.com/shipping-policy/)
- No emissions certification or road-legality claim is made on any page read; the only legal wording is the closed-course disclaimer and the warranty clauses above. — [source](https://powertronicecu.com/warranty-policy/)
- Prices on the official store are shown in USD by default and in INR when the currency switcher is set to INR. No page read labels the INR figure as MRP or states whether GST is included. — [source](https://powertronicecu.com/product/powertronic-ktm-duke-390-2012-2016/)

Note: the official site states PowerTRONIC is meant for closed-course use and that street use voids the warranty. Any Onespot product copy should not claim road legality or emissions compliance; no official page makes such a claim.

## Images (not downloaded)

Official product images exist. None were downloaded; the owner must get permission from Race Dynamics before using them.

- Every PowerTRONIC bike-kit product page has official product photos (the store API reports at least one image for all 212 kits; e.g. generic PowerTRONIC V4 unit/harness shots). Not downloaded; owner must authorise use. — https://powertronicecu.com/product/powertronic-ktm-duke-390-2012-2016/
- PowerTRONIC Quickshifter product photos. Not downloaded. — https://powertronicecu.com/product/powertronic-quickshifter/
- PowerTRONIC Handlebar Map Switch product photos. Not downloaded. — https://powertronicecu.com/product/powertronic-handlebar-map-switch/
- PowerTRONIC V4 hero/overview imagery on the Race Dynamics product page. Not downloaded. — https://racedynamics.com/powertronic-ecu/
- PowerTRONIC V4 shop-by-bike page imagery (unit and accessory blocks). Not downloaded. — https://powertronicecu.com/powertronic-v4-shop-by-bike/

## Official listings not in the owner document

56 official PowerTRONIC kits are not referenced by any owner row (for information only — they are not in the Onespot catalogue source):

- PowerTRONIC Bajaj Dominar 400 (2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-bajaj-dominar-400-2026/
- PowerTRONIC Bajaj NS 200 (2020-2022) — ₹21,500 — https://powertronicecu.com/product/powertronic-bajaj-ns-200-2020-2022/
- PowerTRONIC Bajaj NS 400Z (2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-bajaj-ns-400z-2026/
- PowerTRONIC Beta 125 RR 4T (2020-2023) — ₹21,500 — https://powertronicecu.com/product/powertronic-beta-125-rr-4t-2020-2022/
- PowerTRONIC Beta 125 RR 4T VVA (2021-2023) — ₹21,500 — https://powertronicecu.com/product/powertronic-beta-125-rr-4t-vva-2021-2023/
- PowerTRONIC Fantic Caballero 125 (2021-2022) — ₹21,500 — https://powertronicecu.com/product/powertronic-fantic-caballero-125-2021-2022/
- PowerTRONIC Fantic Caballero 500 (2021-2023) — ₹21,500 — https://powertronicecu.com/product/powertronic-fantic-caballero-500-2021-2023/
- PowerTRONIC Fantic Motard XMF 125 (2021-2022) — ₹21,500 — https://powertronicecu.com/product/powertronic-fantic-motard-xmf-125-2021-2022/
- PowerTRONIC Harley Davidson X440 T (2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-harley-davidson-x440-t-2026/
- PowerTRONIC Hero XMR 210 (2025) — ₹21,500 — https://powertronicecu.com/product/powertronic-hero-xmr-210-2025/
- PowerTRONIC Honda CB 300R (2024) — ₹21,500 — https://powertronicecu.com/product/powertronic-honda-cb-300r-2024/
- PowerTRONIC Honda CB 350 (2025) — ₹21,500 — https://powertronicecu.com/product/powertronic-honda-cb-350-2025/
- PowerTRONIC Honda CBR 125R (2013-2016) — ₹21,500 — https://powertronicecu.com/product/powertronic-honda-cbr-125r-2013-2016/
- PowerTRONIC Honda NX 500 (2024) India Spec only — ₹25,500 — https://powertronicecu.com/product/powertronic-honda-nx-500-2024/
- PowerTRONIC Honda VTX 1800 (2004) — ₹46,500 — https://powertronicecu.com/product/powertronic-honda-vtx-1800-2004/
- PowerTRONIC Husqvarna 701 Supermoto (2018-2020) — ₹25,500 (out of stock) — https://powertronicecu.com/product/powertronic-husqvarna-supermoto-701-2018-2020/
- PowerTRONIC Husqvarna Svartpilen/Vitpilen 125 (2017-2019) — ₹21,500 — https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-125-2017-2019/
- PowerTRONIC Husqvarna Svartpilen/Vitpilen 125 (2020-2023) — ₹21,500 — https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-125-2020-2022/
- PowerTRONIC Husqvarna Svartpilen/Vitpilen 200 (2020-2023) — ₹21,500 — https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-200-2020-2023/
- PowerTRONIC Husqvarna Svartpilen/Vitpilen 401 (2017-2019) — ₹21,500 — https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-401-2017-2019/
- PowerTRONIC Husqvarna Svartpilen/Vitpilen 401 (2020-2023) — ₹21,500 — https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-401-2020-2022/
- PowerTRONIC Husqvarna Svartpilen/Vitpilen/Enduro 701 (2018-2020) — ₹25,500 (out of stock) — https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-enduro-701-2018-2020/
- PowerTRONIC Husqvarna Vitpilen 401 (2024-2025) — ₹21,500 — https://powertronicecu.com/product/powertronic-husqvarna-svartpilen-vitpilen-401-2024/
- PowerTRONIC Kawasaki Ninja 1000 SX (2022) — ₹46,500 — https://powertronicecu.com/product/powertronic-kawasaki-ninja-1000-sx-2022/
- PowerTRONIC Kawasaki Ninja 400 (2019) — ₹25,500 — https://powertronicecu.com/product/powertronic-kawasaki-ninja-400-2019/
- PowerTRONIC Kawasaki Ninja ZX25R (2023-2024) — ₹46,500 — https://powertronicecu.com/product/powertronic-kawasaki-ninja-zx25r-2023/
- PowerTRONIC Kawasaki Z1000 (2015-2016) — ₹46,500 — https://powertronicecu.com/product/powertronic-kawasaki-z1000-2015-2016/
- PowerTRONIC Kawasaki Z650 (2017) — ₹25,500 — https://powertronicecu.com/product/powertronic-kawasaki-z-650-2017/
- PowerTRONIC Kawasaki Z900 (2021) — ₹46,500 — https://powertronicecu.com/product/powertronic-kawasaki-z900-2021/
- PowerTRONIC Kawasaki Z900 (2026) — ₹46,500 — https://powertronicecu.com/product/powertronic-kawasaki-z900-2026/
- PowerTRONIC KTM Adventure 250 (2025) — ₹21,500 — https://powertronicecu.com/product/powertronic-ktm-adventure-250-2025/
- PowerTRONIC KTM Adventure 390 (2026) – 350cc – India Spec Only — ₹21,500 — https://powertronicecu.com/product/powertronic-ktm-adventure-390-2026-350cc-india-spec-only/
- PowerTRONIC KTM Adventure 390 R (2025-2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-ktm-adventure-390-r-2025/
- PowerTRONIC KTM Adventure 390 S/X (2025-2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-ktm-adventure-390-2025-india-spec-only/
- PowerTRONIC KTM Duke 160 (2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-ktm-duke-160-2026/
- PowerTRONIC KTM Duke/Adventure 890 (2020-2021) — ₹25,500 (out of stock) — https://powertronicecu.com/product/powertronic-ktm-duke-890-2020-2021/
- PowerTRONIC KTM Enduro R 390 (2025-2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-ktm-enduro-390-r-2025/
- PowerTRONIC KTM SMC R 390 (2025-2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-ktm-smc-r-390-2025/
- PowerTRONIC Royal Enfield Bullet 350 (2024-2025) — ₹21,500 — https://powertronicecu.com/product/powertronic-royal-enfield-bullet-350-2024-2025/
- PowerTRONIC Royal Enfield Himalayan 440 (2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-royal-enfield-himalayan-440-2026/
- PowerTRONIC Suzuki Gixxer 250 SF (2019) — ₹21,500 — https://powertronicecu.com/product/powertronic-suzuki-gixxer-250-sf-2019/
- PowerTRONIC Suzuki Gixxer 250 SF (2021) — ₹21,500 — https://powertronicecu.com/product/powertronic-suzuki-gixxer-250-2021/
- PowerTRONIC Suzuki Hayabusa (2023-2024) — ₹46,500 — https://powertronicecu.com/product/powertronic-suzuki-hayabusa-2023-2024/
- PowerTRONIC SUZUKI INAZUMA 250 (2015) — ₹25,500 — https://powertronicecu.com/product/powertronic-suzuki-inazuma-250-2015/
- PowerTRONIC Suzuki V-Strom 650 (2019) — ₹46,500 — https://powertronicecu.com/product/powertronic-suzuki-vstrom-2019/
- PowerTRONIC Suzuki V-Strom 650 (2022) — ₹25,500 — https://powertronicecu.com/product/powertronic-suzuki-v-strom-650-2022/
- PowerTRONIC Triumph Street Triple 765 RS (2020) — ₹46,500 — https://powertronicecu.com/product/powertronic-triumph-street-triple-765-rs-2020/
- PowerTRONIC TVS Apache RTX 300 (2026) — ₹21,500 — https://powertronicecu.com/product/powertronic-tvs-apache-rtx-300-2026/
- PowerTRONIC Yamaha MT03 (2017) — ₹25,500 — https://powertronicecu.com/product/powertronic-yamaha-mt-03-2017/
- PowerTRONIC Yamaha MT125 (2019-2022) — ₹21,500 — https://powertronicecu.com/product/powertronic-yamaha-mt-125-2020-2022/
- POWERTRONIC YAMAHA MT15 (2025) — ₹21,500 — https://powertronicecu.com/product/powertronic-yamaha-mt15-2025/
- PowerTRONIC Yamaha R15 V4 (2022) — ₹21,500 — https://powertronicecu.com/product/powertronic-yamaha-r15-v4-2022/
- PowerTRONIC Yamaha XSR 125 (2020-2022) — ₹21,500 — https://powertronicecu.com/product/powertronic-yamaha-xsr-125-2021-2022/
- PowerTRONIC Yamaha YZF R125 (2019-2022) — ₹21,500 — https://powertronicecu.com/product/powertronic-yamaha-r125-2019-2022/
- PowerTRONIC Yamaha YZF R3 (2020) — ₹25,500 — https://powertronicecu.com/product/powertronic-yamaha-r3-2020/
- PowerTRONIC Yamaha YZF R3 (2024) — ₹25,500 — https://powertronicecu.com/product/powertronic-yamaha-yzf-r3-2024/

## Limitations

- Bike list and INR prices were read from the official store's public WooCommerce Store API (same data that renders the product pages) rather than by opening all 212 product pages; 4 product pages plus both accessory pages were opened and matched the API exactly. Every API slug matched the official product sitemap.
- Prices are the official online-store prices in INR mode at the time of check. The official site does not label them MRP and does not say whether GST is included; dealer prices may differ. The store's default currency is USD.
- The site's interactive "Search by Vehicle" finder is script-driven and was not used; the store category "PowerTRONIC V4" (212 kits) was used as the official compatibility list.
- No SKU/part numbers are published for bike kits (only the map switch has SKU PT-MS).
- Several official titles and URL slugs disagree on years (e.g. Dominar 400 UG title 2019-2024 vs slug 2019-2020; X440 title 2023 vs slug 2024; NS 200 title 2016-2021 vs slug 2016-2019). The product title was treated as authoritative, and rows depending on such conflicts are flagged in notes.
- Installation manuals, map files and firmware were not downloaded or read.
- Out-of-stock status (8 KTM/Husqvarna large-capacity kits) reflects the moment of the check only.
- Matching was done by hand against official titles; "official_match" requires the model and the owner's full year range to be covered without conflict. Name-only typos (e.g. owner "CBR 1000R" vs official "CBR 1000RR") were treated as matches and flagged.
- Third-party resellers (e.g. Amazon India listings mentioned in the FAQ as a purchase route) were not consulted and are not used as evidence.
