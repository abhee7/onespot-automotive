# Demo Data Cleanup — Record

**Date:** 30 Nov 2026 · **Script:** `scripts/cleanup-demo.ts` (dry-run by default, `--apply` to delete, one transaction;
since Dec 2026 a database that is not on this computer also needs `--allow-remote`)

## Backups (taken first)
| Environment | File (git-ignored `backups/`) | Size |
|---|---|---|
| Local PostgreSQL | `local-onespot-<stamp>.dump` | 97 KB |
| Production Neon (`eu-west-2`) | `production-neon-<stamp>.dump` | 145 KB |

Restore: `pg_restore --clean --no-owner --no-privileges -d "<DATABASE_URL_UNPOOLED>" backups/<file>.dump`

For any future cleanup, take the backup with `scripts/security/backup-encrypt.ps1` instead (encrypted, connection string
kept out of the command line, decryption checked) and prove it restores with `scripts/security/restore-test.ps1` on
this computer before deleting anything. Backup files (`*.dump`, `*.gpg`, `*.sql.gz`) are git-ignored wherever they are.

## Selection rule
Flag-based only — never by name or guess: `isSample` on Customer / Enquiry / Review / Product / Brand / Modification,
orders belonging to sample customers, and `MediaAsset` rows with `provider = external` in the demo folders
(`products`, `modifications`, `gallery`).

Before applying, production was inspected for genuine records: **0 non-sample customers, 0 non-sample enquiries,
0 non-sample media**; only the 2 admin/staff users were unflagged. (Local had one unflagged test customer + order
created during QA; it was preserved — its order line keeps its name/SKU/price snapshot.)

## Removed
| Record | Local | Production |
|---|---|---|
| Demo products (with their images, fitment, inventory logs) | 40 | 40 |
| Fictional brands | 8 | 8 |
| Sample reviews | 10 | 10 |
| Sample modification builds (+ images) | 6 | 6 |
| Sample customers (+ addresses) | 12 | 12 |
| Sample orders (+ items) | 30 | 30 |
| Sample enquiries | 10 | 10 |
| Demo media library entries (Unsplash references) | 113 | 113 |

## Preserved
Admin & staff users · store settings · 10 categories · 10 motorcycle brands / 33 models · 23 real "Brands we deal in"
with their 12 official logos · Onespot logo/icons · UI/design photography (hero, category banners, Shop by Bike model
images — these are site imagery, not product photos) · every non-sample record.

## Repository changes
- Deleted demo seed datasets: `prisma/seed-data/{products,products-bike-specific,brands,reviews,modifications,customers,orders,enquiries}.ts`.
- `prisma/seed.ts` is now a **non-destructive bootstrap** (upserts settings, categories, motorcycles, real brands; never
  deletes, never creates demo data). Since Dec 2026 it creates accounts only on a database with no admin yet, with no
  built-in passwords (random ones are printed once, locally only), and the first account is the Super Admin.
- Storefront: no fake fallbacks; empty catalogue shows *"Products are being updated. Check back soon."*

## Retained historical demo data
None in production. Locally: one QA test order (unflagged) — harmless, can be deleted from Admin → Orders.
