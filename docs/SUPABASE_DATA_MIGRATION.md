# Copying the data

How the rows get from one PostgreSQL server to another. The tables themselves come from our own migrations, never from a
dump, so a newer source server does not matter.

## The scripts

All in `scripts/supabase/`. Run them with `npx tsx scripts/supabase/<name>`.

| Script | What it does | Writes to a database |
|---|---|---|
| `check-connection.ts` | Reaches the new database, encrypted, also through the website's own driver | No |
| `migrate.ts` | Shows missing migrations; `--apply` applies them | Only with `--apply` |
| `verify-schema.ts` | Tables, migrations, audit log protection, order numbers, no public access | No |
| `export-data.ts` | Reads the source into files | No |
| `import-data.ts` | Rehearses the copy; `--apply` keeps it | Only with `--apply` |
| `compare-data.ts` | Row counts and every value, against the files or `--live` against the source | No |
| `check-integrity.ts` | Links between rows, order totals and numbers, price and publication states | No |
| `validate.ts` | The three checks together, with a report | No |
| `check-data-api.ts` | Tries to read every table with the public key | No |

They use `SOURCE_DATABASE_URL`, `TARGET_DATABASE_URL`, `TARGET_POOLED_URL` and `DATABASE_CA_CERT` from `.env.migration`
(git-ignored), never the website's own `DATABASE_URL`. They print host names only.

## What protects the data

- The source is read in one read-only transaction, so all tables show the same moment.
- The copy is **one transaction**. Before it is kept, every table is compared with the export: number of rows and a
  fingerprint of every value. Any difference undoes everything.
- Existing rows are never changed or deleted. Running it again adds nothing.
- A target on Neon is refused, and so are the source itself and the transaction pooler. Any database that is not on this
  computer also needs `--allow-remote`.
- Order numbers continue where they were and are never set back.
- Changed export files, missing migrations and open tables stop the copy.

## Changed or left out on purpose

| What | Why |
|---|---|
| `AdminSession`: open sessions are marked ended | Everyone signs in again |
| `PasswordResetToken`: unused links are marked used | Old links stop working |
| `RateLimit` is not copied | Counters that expire within hours |
| `_prisma_migrations` is not copied | Prisma writes it when it creates the tables |
| Schemas of the host (`neon_auth`, or `auth` on Supabase) are not copied | Not part of the shop. Listed with row counts in every report |

Pictures stay on Cloudinary. Only their addresses are copied, unchanged.

## Steps

Fill `.env.migration` (see `SUPABASE_SETUP.md`), and add the source:

```
SOURCE_DATABASE_URL="<address of the database to copy from; for Neon the unpooled one>"
```

1. `migrate.ts --apply --allow-remote`, then `verify-schema.ts`
2. `export-data.ts` prints the folder it made
3. `import-data.ts --from <folder> --allow-remote` rehearses
4. `import-data.ts --from <folder> --apply --allow-remote` keeps it
5. `validate.ts --from <folder>`. **Anything other than "Ready" means stop.**
6. Delete the export folder. **It holds customer data and is not encrypted.**

If step 4 fails nothing was kept: fix the cause and repeat it. If the new database already holds different rows, start
again with a new, empty project, because rows in the audit log cannot be removed.

## Practise from a backup instead of the live database

A backup from Neon does not restore on any other server as it is: Neon adds a setting of its own (`pg_attver`) that makes
PostgreSQL refuse the table. `scripts/security/restore-test.ps1` now removes those lines. To practise, restore a backup
into a local database in the same way and use that as the source.
