# PowerTRONIC — price validation

Generated 2026-12-08. The PDF MRP is the source of truth and is stored exactly as printed (`referenceMrp`, `pdfPage`, `pdfFile`, `priceExtractedAt`, `currency` = INR). The Onespot selling price is separate (on each listing product) and **none has been set or approved**. No wholesale cost, discount or margin was recorded.

## 1. Totals

| Measure | Total |
|---|---|
| Prices extracted | 175 (173 ECU rows + 2 accessories) |
| PDF vs Onespot records | 173 match, 0 differ |
| Match the official store price | 153 |
| Differ from the official store | 1 |
| No official price to compare (PDF only) | 19 |
| Accessories | Map Switch ₹1,999, Quickshifter ₹13,000 (printed in the Year column; MRP column blank) |

Rows per PDF page: p.2: 22, p.3: 46, p.4: 37, p.5: 36, p.6: 32.

## 2. MRP values in the PDF

| MRP | Rows |
|---|---|
| ₹21,500 | 89 |
| ₹25,500 | 41 |
| ₹32,990 | 1 |
| ₹46,500 | 42 |

## 3. Differs from the official store (PDF value kept, hidden from customers)

| Ref | Motorcycle | PDF MRP | Official | Notes |
|---|---|---|---|---|
| PT-018 | BSA Goldstar (2024) | ₹25,500 | ₹21,500 | MRP: PDF ₹25,500 vs official store ₹21,500 for "PowerTRONIC- BSA GOLD STAR 650 INDIA SPEC ONLY (2024)" (store price is not labelled MRP; GST not stated). PDF value kept. Official kit is titled GOLD STAR 650 INDIA SPEC ONLY. |

## 4. PDF only (no official price found)

| Ref | Motorcycle | PDF MRP | Page |
|---|---|---|---|
| PT-001 | Aprilia RSV4 (2014) | ₹46,500 | p.2 |
| PT-002 | Aprilia RS457 (2024) | ₹25,500 | p.2 |
| PT-014 | Benelli TRK 502 (2021-2022 & 2024) | ₹25,500 | p.2 |
| PT-043 | Kawasaki ER-6N (2012-2018) | ₹25,500 | p.3 |
| PT-046 | Kawasaki Ninja 250SL (2012-2016) | ₹25,500 | p.3 |
| PT-049 | Kawasaki Ninja 650R (2006-2011) | ₹25,500 | p.3 |
| PT-051 | Kawasaki Ninja 650R (2019-2020) | ₹25,500 | p.3 |
| PT-057 | Kawasaki Versys 650 (2012-2018) | ₹25,500 | p.3 |
| PT-094 | KTM LC8/950 Adventure (2008) | ₹25,500 | p.4 |
| PT-105 | Piaggio Vespa (-) | ₹21,500 | p.4 |
| PT-139 | Suzuki VStorm 650 (2004-2018) | ₹46,500 | p.5 |
| PT-143 | Triumph Speed 400 (2023 & 2025) | ₹21,500 | p.6 |
| PT-144 | Triumph Scrambler 400 (2023 & 2025) | ₹21,500 | p.6 |
| PT-145 | Triumph Thruxton 400 (2025) | ₹21,500 | p.6 |
| PT-146 | Triumph T4 400 (2025) | ₹21,500 | p.6 |
| PT-147 | TVS Apache RTR 200 (2016-2019) | ₹21,500 | p.6 |
| PT-151 | TVS Apache RTR 310 (2024) | ₹21,500 | p.6 |
| PT-172 | Yezdi Roadster (2022) | ₹21,500 | p.6 |
| PT-173 | Yezdi Scrambler (2022) | ₹21,500 | p.6 |

## 5. Earlier corrections (owner's PDF vs first transcription)

- Z800 (2013–2016), Z900 (2018–2019) and ZX25R (2020–2021) are ₹46,500 (were transcribed as ₹25,500).
- R15 V2 first row is 2011–2013 (was transcribed as 2011–2014).
Both re-confirmed by the independent extraction on 2026-12-08.

## 6. Printed text vs display text

The independent extraction found 137 formatting/wording differences across 130 records between the PDF print and the readable names used on the site. The printed text is stored unchanged in `pdfModelText` / `pdfYearText` / `pdfManufacturerText`, and each difference is in the record's change history:
- 123 year ranges: hyphen printed, en dash displayed.
- PT-125, PT-126: printed "2021- 2025". PT-105 Vespa: printed "-", displayed "Not specified".
- PT-142: printed **"Street Tripple RS 765"**, displayed "Street Triple RS 765" (the only spelling change).
- PT-148 "4v" → "4V"; PT-160–165 "R15 V 1/2/3/4/M" → "R15 V1…"; PT-113 double space.
- PT-017 printed "BMW" (displayed "BMW Motorrad"); PT-019 printed "Harley Davidson" (displayed "Harley-Davidson").
No price was affected.
