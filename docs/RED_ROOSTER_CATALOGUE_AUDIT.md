# Red Rooster Performance - Catalogue Audit

Extracted: 2026-11-30T13:46:57.680Z. Source: https://redroosterperformance.com (Shopify). Review data only; nothing is published automatically.

## Method

- Public read-only Shopify JSON endpoints: `/collections.json`, `/collections/all/products.json` (paginated to the end), `/collections/<handle>/products.json` per collection, `/meta.json`, and one product HTML page (JSON-LD) to confirm currency.
- Total HTTP requests: 76. Sequential, >= 1250 ms apart, honest User-Agent.
- robots.txt disallowed paths (/admin, /cart, /checkout, /checkouts, /orders, /account) were never requested. Agent-addressed text on the site was treated as data and not acted on.
- Blocked or refused responses: /products/altair-black (HTTP 429, blocked/rate-limited; extraction stopped).
- **Stopped (429):** Blocked on /products/altair-black: HTTP 429 This occurred on the final optional step (one product HTML page for JSON-LD currency); all catalogue JSON had already been fetched. Currency INR came from /meta.json. No retry or bypass was attempted, so live HTML spot-checks were not performed.
- Currency: INR (/meta.json). Prices are the source's published prices, not Onespot cost or selling prices.
- No images were downloaded; only URL, size and alt metadata are recorded. `sourceAvailable` is the source's own flag, not Onespot stock.

## Totals

| Metric | Value |
|---|---|
| Products | 216 |
| Variants | 455 |
| Collections | 73 |
| Products with images | 215 (533 image records) |
| Products missing SKU (any variant) | 165 |
| Products missing description | 40 |
| Products with no parsed specs | 178 |
| Products with no compatibility detected | 10 |
| Products with performance/legal claim wording | 75 |
| EXTRACTED / NEEDS_REVIEW | 50 / 166 |

## Price range (source, per variant)

INR 250 to INR 22600.

## Collections

| Handle | Title | Source count | Products found |
|---|---|---|---|
| 42 | 42 | 4 | 4 |
| 42-bobber | 42 Bobber | 6 | 3 |
| accessories | Accessories | 99 | 63 |
| adventure | Adventure | 1 | 0 |
| adventure-250 | Adventure 250 | 1 | 1 |
| adventure-390 | Adventure 390 | 2 | 2 |
| aerox-155 | Aerox 155 | 1 | 1 |
| all | All | 285 | 0 |
| all-exhaust | All Exhaust | 176 | 150 |
| bajaj | Bajaj | 3 | 3 |
| bear-650 | Bear 650 | 3 | 3 |
| bullet-350 | Bullet 350 | 15 | 7 |
| bullet-500 | Bullet 500 | 4 | 4 |
| cb-350 | CB 350 | 6 | 6 |
| cb-350-rs | CB 350 RS | 5 | 5 |
| classic | Classic | 4 | 4 |
| classic-350 | Classic 350 | 11 | 11 |
| classic-350-reborn | Classic 350 Reborn | 18 | 9 |
| classic-500 | Classic 500 | 6 | 6 |
| classic-650 | Classic 650 | 18 | 18 |
| continental-gt-650 | Continental GT 650 | 32 | 17 |
| dominar-250 | Dominar 250 | 3 | 3 |
| dominar | Dominar 400 | 3 | 3 |
| duke-250 | Duke 250 (Gen 1) | 1 | 1 |
| duke-250-gen-2 | Duke 250 (Gen 2) | 1 | 1 |
| duke-250-gen-3 | Duke 250 (Gen 3) | 1 | 1 |
| duke-390-bs3 | Duke 390 (BS3) | 1 | 1 |
| duke-390-bs4 | Duke 390 (BS4) | 1 | 1 |
| duke-390-bs6 | Duke 390 (BS6) | 2 | 2 |
| electra-350 | Electra 350 | 3 | 3 |
| eligible-products | Eligible Products | 207 | 178 |
| featured-products | Featured Products | 31 | 25 |
| goan-classic-350 | Goan Classic 350 | 8 | 8 |
| gt-535 | GT 535 | 1 | 1 |
| guerrilla-450 | Guerrilla 450 | 5 | 5 |
| hness-cb-350 | H'ness CB 350 | 5 | 5 |
| harley | Harley | 0 | 0 |
| hero-1 | Hero | 6 | 6 |
| himalayan | Himalayan | 6 | 6 |
| himalayan-450 | Himalayan 450 | 15 | 12 |
| honda | Honda | 16 | 16 |
| hunter-350 | Hunter 350 | 11 | 7 |
| interceptor-650 | Interceptor 650 | 29 | 14 |
| jawa | Jawa | 5 | 4 |
| jawa-42-fj | Jawa 42 FJ | 2 | 2 |
| ktm | KTM | 10 | 10 |
| meteor-350 | Meteor 350 | 17 | 8 |
| perak | Perak | 1 | 0 |
| rc-390 | RC 390 | 1 | 1 |
| roadster | Roadster | 6 | 6 |
| ronin-225 | Ronin 225 | 3 | 0 |
| royal-enfield | Royal Enfield | 127 | 106 |
| rtz-colllection | Rtz colllection | 32 | 32 |
| scram-411 | Scram 411 | 5 | 5 |
| scram-440 | Scram 440 | 5 | 5 |
| scrambler | Scrambler | 1 | 0 |
| shotgun-650 | Shotgun 650 | 3 | 2 |
| standard-350 | Standard 350 | 6 | 3 |
| standard-500 | Standard 500 | 3 | 3 |
| super-meteor-650 | Super Meteor 650 | 13 | 13 |
| test | Test | 1 | 1 |
| thunderbird-350 | Thunderbird 350 | 6 | 3 |
| thunderbird-500 | Thunderbird 500 | 3 | 3 |
| thunderbird-x-350 | Thunderbird X 350 | 6 | 3 |
| triumph | Triumph | 12 | 12 |
| triumph-scrambler-400 | Triumph Scrambler 400 X | 6 | 6 |
| triumph-speed-400 | Triumph Speed 400 | 6 | 6 |
| triumph-speed-t4 | Triumph Speed T4 | 6 | 6 |
| tvs | TVS | 3 | 0 |
| xpulse-200 | Xpulse 200 | 3 | 3 |
| xpulse-210 | Xpulse 210 | 3 | 3 |
| yamaha | Yamaha | 1 | 1 |
| harley-davidson | Yezdi | 7 | 6 |

## Product types

| Type | Count |
|---|---|
| (none) | 151 |
| Exhaust | 37 |
| Accessories | 23 |
| Header Pipe | 3 |
| tshirt | 1 |
| Helmet | 1 |

## Vendors

| Vendor | Count |
|---|---|
| Red Rooster Performance | 155 |
| RED ROOSTER PERFORMANCE (INTERNATIONAL) PRIVATE LIMITED | 37 |
| Red Rooster | 18 |
| redroosterperformance | 6 |

## Compatibility summary (unverified fitment)

44 distinct make/model pairs detected from titles, tags and descriptions.

| Make / model | Count |
|---|---|
| Royal Enfield Classic 350 | 35 |
| Royal Enfield Continental GT 650 | 25 |
| Royal Enfield Himalayan 450 | 23 |
| Royal Enfield Interceptor 650 | 22 |
| Honda CB350 | 16 |
| Royal Enfield Super Meteor 650 | 13 |
| Royal Enfield Bullet 350 | 13 |
| Royal Enfield Thunderbird 350 | 12 |
| Royal Enfield Scram 411 | 11 |
| Triumph Speed 400 | 9 |
| Royal Enfield Meteor 350 | 8 |
| Jawa 42 | 7 |
| Royal Enfield Hunter 350 | 7 |
| Triumph Scrambler 400 X | 6 |
| Triumph Speed T4 | 6 |
| Honda CB 350 | 6 |
| Royal Enfield Classic 650 I | 5 |
| Royal Enfield Classic 650 P | 5 |
| Honda CB 350 RS | 5 |
| Royal Enfield Guerrilla 450 | 5 |
| KTM Duke 390 | 4 |
| Bajaj Dominar 400 | 3 |
| Triumph Scrambler 400X | 3 |
| Yezdi Roadster Bs6 | 3 |
| KTM Duke 250 | 3 |
| Royal Enfield UCE 350 | 3 |
| Hero Xpulse 200 | 3 |
| Hero Xpulse 210 | 3 |
| Royal Enfield Bullet 500 | 3 |
| Royal Enfield Classic 500 | 3 |
| Royal Enfield Electra 350 | 3 |
| Royal Enfield Standard 350 | 3 |
| Royal Enfield Standard 500 | 3 |
| Royal Enfield Thunderbird 500 | 3 |
| Royal Enfield Bear 650 | 3 |
| Royal Enfield Himalayan 411 | 3 |
| Royal Enfield Scram 440 | 3 |
| Royal Enfield Shotgun 650 | 2 |
| Honda CB 350 H | 2 |
| KTM Adventure 390 | 2 |
| Royal Enfield Classic 650 | 1 |
| KTM Adventure 250 | 1 |
| KTM RC 390 | 1 |
| Royal Enfield GT 535 | 1 |

## Review flags

| Flag | Count |
|---|---|
| no_specs | 178 |
| missing_sku | 165 |
| description_has_claims | 75 |
| multi_variant | 58 |
| missing_description | 40 |
| no_compatibility | 10 |
| no_images | 1 |
| price_missing | 1 |

## Products needing review

166 products. Blocking reasons only (see flag counts for others).

| Handle | Reasons |
|---|---|
| altair-black | missing_sku |
| altair-matte | missing_sku |
| altair-polish | missing_sku |
| astral-clamp | missing_sku, missing_description, no_compatibility |
| astral-heat-shield-black | missing_sku, missing_description |
| astral-heat-shield | missing_sku, missing_description |
| astral-heat-shield-polish | missing_sku, missing_description |
| astral-pro-clamp | missing_sku, missing_description, no_compatibility |
| atlas-clamp | missing_sku, missing_description, no_compatibility |
| atlas-heat-shield-black | missing_sku, missing_description |
| atlas-heat-shield | missing_sku, missing_description |
| atlas-heat-shield-polish | missing_sku, missing_description |
| atlas-pro-heat-shield-black | missing_sku, missing_description, no_compatibility |
| atlas-pro-heat-shield-matte | missing_sku, missing_description, no_compatibility |
| atlas-pro-polish | missing_sku, missing_description, no_compatibility |
| blaze-black-for-triumph-scrambler-400-x | missing_sku |
| blaze-matte-for-triumph-scrambler-400-x | missing_sku |
| blaze-polish-for-triumph-scrambler-400-x | missing_sku |
| blaze-black | missing_sku |
| blaze-black-for-triumph-speed-t4 | missing_sku |
| blaze-matte | missing_sku |
| blaze-matte-for-triumph-speed-t4 | missing_sku |
| blaze-polish | missing_sku |
| blaze-polish-for-triumph-speed-t4 | missing_sku |
| blaze-header-pipes-black | missing_sku, missing_description |
| blaze-header-pipes-matte | missing_sku, missing_description |
| blaze-header-pipes-polish | missing_sku, missing_description |
| celesta-black | missing_sku |
| celesta-polish | missing_sku |
| celesta-max-for-yezdi-roadster-bs6-2-0-black | missing_sku |
| celesta-max-for-yezdi-roadster-bs6-2-0-matte | missing_sku |
| celesta-max-for-yezdi-roadster-bs6-2-0-polish | missing_sku |
| celesta-pro-black | missing_sku |
| celesta-pro-polish | missing_sku |
| db-killer | missing_sku, missing_description |
| db-killer-1 | missing_sku, missing_description |
| db-killer-for-gt-twins-matte | missing_sku, missing_description |
| db-killersingle-matte | missing_sku, missing_description |
| euro-clamp | missing_sku, missing_description |
| galactic-duke-250-gen-2 | missing_sku |
| galactic-duke-390-bs4 | missing_sku |
| galactic-matte-2025-for-duke-390 | missing_sku, missing_description |
| header-pipe-bend-pipe-for-honda-cb-350-cb-350-c-black | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-cb-350-c-matte | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-cb-350-c-polsih | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-h-ness-black | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-h-ness-matte | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-h-ness-polish | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-rs-polish-copy | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-rs-matte | missing_sku |
| header-pipe-bend-pipe-for-honda-cb-350-rs-polish | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-classic-350-black | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-classic-350-matte | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-classic-350-polish | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-classic-350-reborn-rumbler-ace-black | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-classic-350-reborn-rumbler-ace-matte | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-classic-350-reborn-rumbler-ace-polish | missing_sku |
| header-pipe-black-for-gt-and-interceptor-650 | missing_sku |
| stellar-header-pipe-matte | missing_sku |
| stellar-header-pipe-polish | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-meteor-350-black-fits-rrp-polestar-pro-stock-exhaust-copy | missing_sku |
| header-pipe-bend-pipe-for-royal-enfield-meteor-350-polish-fits-rrp-polestar-pro-stock-exhaust | missing_sku |
| header-pipe-for-royal-enfield-super-meteor-650-black | missing_sku, missing_description |
| header-pipe-for-royal-enfield-super-meteor-650-matte | missing_sku, missing_description |
| header-pipe-polish-for-super-meteor-650 | missing_sku, missing_description |
| hunter-350-header-pipe-black | missing_sku, missing_description |
| hunter-350-header-pipe-matte | missing_sku, missing_description |
| hunter-350-header-pipe-polish | missing_sku, missing_description |
| luna | missing_sku, no_compatibility |
| oil-filler-caps-black-1 | missing_sku |
| oil-filler-caps-matte-1 | missing_sku |
| oil-filler-caps-polish | missing_sku |
| orion-exhaust-black | missing_sku |
| orion-exhaust-matte | missing_sku |
| orion-exhaust-polish | missing_sku |
| orion-exhaust-black-for-himalayan-450 | missing_sku |
| orion-exhaust-matte-for-himalayan-450 | missing_sku |
| orion-exhaust-polish-for-himalayan-450 | missing_sku |
| pegasus-max-black | missing_sku |
| pegasus-max-matte | missing_sku |
| pegasus-max-polish-1 | missing_sku |
| polaris-for-xpulse-200-black | missing_sku |
| polaris-for-xpulse-200-matte | missing_sku |
| polaris-for-xpulse-200-polish | missing_sku |
| polaris-for-xpulse-210-black | missing_sku |
| polaris-for-xpulse-210-matte | missing_sku |
| polaris-for-xpulse-210-polish | missing_sku |
| polestar-polish | missing_description, no_images, no_compatibility, price_missing |
| red-rooster-performance-header-pipe-for-royal-enfield-classic-350-goan-black-finish | missing_sku |
| red-rooster-performance-header-pipe-for-royal-enfield-classic-350-goan-matte-finish | missing_sku |
| red-rooster-performance-header-pipe-for-royal-enfield-classic-350-goan-polish-finish | missing_sku |
| redrooster-t-shirt | missing_sku, no_compatibility |
| galactic-duke-250 | missing_sku |
| galactic-duke-390-bs3 | missing_sku |
| galactic-adventure-250 | missing_sku |
| galactic-adventure-390 | missing_sku |
| galactic-rc-390 | missing_sku |
| rrp-galactic-v2-0-exhaust-for-ktm-adventure-390-x-s-enduro-2025-2026 | missing_sku |
| galactic-duke-390-bs6 | missing_sku |
| galactic-duke-250-gen-3 | missing_sku |
| redrooster-premium-helmet | missing_sku, no_compatibility |
| rumbler-ace-clamps | missing_sku, missing_description |
| rumbler-ace-black-for-goan-classic-350 | missing_sku |
| rumbler-ace-matte-for-goan-classic-350 | missing_sku |
| rumbler-exhaust-for-royal-enfield-bullet-350-2010-2023-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-bullet-350-2010-2023-matte | missing_sku |
| rumbler-exhaust-for-royal-enfield-bullet-500-2010-2023-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-bullet-500-2010-2023-matte | missing_sku |
| rumbler-black | missing_sku |
| rumbler-matte | missing_sku |
| rumbler-polish-1 | missing_sku |
| rumbler-exhaust-for-royal-enfield-classic-500-2010-2023-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-classic-500-2010-2023-matte | missing_sku |
| rumbler-exhaust-for-royal-enfield-electra-350-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-electra-350-matte | missing_sku |
| rumbler-exhaust-for-royal-enfield-electra-350-polish | missing_sku |
| rumbler-exhaust-for-royal-enfield-standard-350-2010-2023-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-standard-350-2010-2023-matte | missing_sku |
| rumbler-exhaust-for-royal-enfield-standard-500-2010-2023-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-standard-500-2010-2023-matte | missing_sku |
| rumbler-exhaust-for-royal-enfield-thunderbird-350-2010-2023-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-thunderbird-350-2010-2023-matte | missing_sku |
| rumbler-exhaust-for-royal-enfield-thunderbird-500-2010-2023-black | missing_sku |
| rumbler-exhaust-for-royal-enfield-thunderbird-500-2010-2023-matte | missing_sku |
| rumbler-black-for-thunderbird-350x | missing_sku |
| rumbler-polish-for-thunderbird-350x | missing_sku |
| rumbler-matte-for-thunderbird-350x | missing_sku |
| rumbler-max-clamp | missing_sku, missing_description |
| stand-stopper | missing_sku, missing_description |
| standard-clamp | missing_sku, missing_description |
| stellar-black | missing_sku |
| stellar-matte | missing_sku |
| stellar-polish | missing_sku |
| stellar-black-for-interceptor-650 | missing_sku |
| stellar-matte-for-interceptor-650 | missing_sku |
| stellar-polish-for-interceptor-650 | missing_sku |
| stellar-heat-shield-black | missing_sku, missing_description |
| stellar-heat-shield-matte | missing_sku, missing_description |
| stellar-heat-shield-polish | missing_sku, missing_description |
| stellar-pro-black | missing_sku |
| stellar-pro-matte | missing_sku |
| stellar-pro-polish | missing_sku |
| stellar-pro-black-for-interceptor-650 | missing_sku |
| stellar-pro-matte-for-interceptor-650 | missing_sku |
| stellar-pro-polish-for-interceptor-650 | missing_sku |
| stellar-x-db-killer | missing_sku, missing_description |
| stellar-x-black-for-royal-enfield-bear-650 | missing_sku |
| stellar-x-polish-for-royal-enfield-bear-650 | missing_sku |
| vertex-black | missing_sku |
| vertex-matte | missing_sku |
| ... | 16 more in the JSON (importStatus = NEEDS_REVIEW) |

## Usage notice

Every description, title and image reference here is Red Rooster Performance's material. Permission from the rights holder is required before republishing any of it on the Onespot site. This extraction implies no reseller, dealer or partnership relationship with Red Rooster Performance or its brands.

