# PowerTRONIC and FuelX image upload report

Database: local. Generated 2026-12-15 by `scripts/race-dynamics/image-report.ts`.

| Product | Photos in Cloudinary | Image entries using them | Photos waiting for permission | Entries waiting | Approved, not uploaded yet | Held back |
|---|---|---|---|---|---|---|
| FuelX Lite | 4 | 509 | 0 | 0 | 0 | 0 |
| FuelX Pro+ | 56 | 753 | 0 | 0 | 0 | 13 |
| PowerTRONIC ECU | 7 | 7 | 0 | 0 | 0 | 0 |
| PowerTRONIC Map Switch | 2 | 2 | 0 | 0 | 0 | 0 |
| PowerTRONIC Quickshifter | 1 | 1 | 0 | 0 | 0 | 0 |

- **Photo** means one distinct picture. **Entry** means a product showing it. The same picture is uploaded once and shared.
- **Waiting for permission:** nothing is uploaded or shown to customers until an admin records the permission.
- **Held back:** dyno charts that name a different motorcycle from the listing. They are never shown.
- **PowerTRONIC motorcycle listings without photos of their own:** 227. A listing with a verified V3 or V4 unit shows the official photos of that generation; the others show no photo.
- **Failed uploads on record:** 0

## Uploading after permission is confirmed

1. Admin > FuelX > image permission: record who gave the permission and when, and approve.
2. On the same page, press Upload for each FuelX product.
3. Run this report again.
