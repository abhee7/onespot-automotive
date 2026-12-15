# PowerTRONIC and FuelX image upload report

Database: local. Generated 2026-12-15 by `scripts/race-dynamics/image-report.ts`.

| Product | Photos in Cloudinary | Image entries using them | Photos waiting for permission | Entries waiting | Approved, not uploaded yet |
|---|---|---|---|---|---|
| FuelX Lite | 0 | 0 | 4 | 509 | 0 |
| FuelX Pro+ | 0 | 0 | 60 | 766 | 0 |
| PowerTRONIC ECU | 7 | 7 | 0 | 0 | 0 |
| PowerTRONIC Map Switch | 2 | 2 | 0 | 0 | 0 |
| PowerTRONIC Quickshifter | 1 | 1 | 0 | 0 | 0 |

- **Photo** means one distinct picture. **Entry** means a product showing it. The same picture is uploaded once and shared.
- **Waiting for permission:** nothing is uploaded or shown to customers until an admin records the permission.
- **PowerTRONIC motorcycle listings without photos of their own:** 227. A listing with a verified V3 or V4 unit shows the official photos of that generation; the others show no photo.
- **Failed uploads on record:** 0

## Uploading after permission is confirmed

1. Admin > FuelX > image permission: record who gave the permission and when, and approve.
2. Admin > Catalogue import > Race Dynamics > Upload images.
3. Run this report again.
