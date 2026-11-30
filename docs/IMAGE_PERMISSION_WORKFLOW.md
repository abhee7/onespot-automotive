# Image Permission Workflow

Third-party product photography is copyrighted. Onespot only **publishes** images it hosts itself, and only copies a
source's images when the rights are recorded.

## States (`ProductImage.permission`)
| State | Meaning | Shown on storefront? |
|---|---|---|
| `SOURCE_REFERENCE` | URL kept as provenance metadata only | No |
| `AWAITING_PERMISSION` | rights not established | No |
| `AUTHORIZED` | rights confirmed for the source; not yet copied to Onespot storage | No |
| `UPLOADED` | copied to Onespot storage (Cloudinary) or uploaded by an admin | **Yes** |
| `MISSING` | the source had no image | — |

The storefront never hotlinks source images (e.g. `cdn.shopify.com`); admin screens may display source URLs for review.

## Source-level authorisation (`CatalogueSource`)
- **Red Rooster Performance** — `imagesAuthorized = true`, `descriptionsAuthorized = true`.
  Note recorded: *"Owner confirmed on 2026-11-30 that Onespot has written permission/licence from Red Rooster
  Performance to use product photos and descriptions. Keep a copy of the written permission on file."*
- Changing authorisation is ADMIN-only and logged (Admin → Catalogue import → Source authorisation).
- This does **not** state or imply that Onespot is an official dealer or partner of Red Rooster.

## Flow
1. **Import** → images are created as `AUTHORIZED` (source authorised) or `AWAITING_PERMISSION` (not authorised),
   with `sourceUrl` kept.
2. **Upload to Cloudinary** (Admin → Catalogue import / product page → *Upload authorised images*): only for
   `AUTHORIZED` images and only when `CLOUDINARY_*` is configured. Original-quality download → type/size validation →
   Cloudinary `onespot/products/<slug>` → state `UPLOADED` with `publicId`, dimensions; thumbnails via Cloudinary
   transformations (`f_auto,q_auto,w_…`). Gallery order is preserved.
3. **Publish** requires at least one `UPLOADED` image (publish checklist).
4. Admins can always upload Onespot's own photographs instead (state `UPLOADED` directly).

## Current blocker
`CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET` are not configured locally or on Vercel, so
authorised images cannot be copied yet and imported products cannot pass the publish checklist. Add the three variables
(see `docs/ENVIRONMENT_SETUP.md`), then run *Upload authorised images*.

## Never
- Use AI-generated images to represent real products.
- Publish `AUTHORIZED`/`AWAITING_PERMISSION`/`SOURCE_REFERENCE` URLs directly.
- Fall back to local filesystem storage in production.
