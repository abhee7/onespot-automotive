# The way back to Neon

Which way depends on one question: **has the shop been reopened on Supabase?**

## Not reopened (before step 9 of the cutover)

Nothing is lost, because nobody could order.

1. ✋ Vercel → Deployments → the last version from before the maintenance → **Instant Rollback**. That version keeps its
   own settings, so it uses Neon and is open.
2. ✋ Put the old values of `DATABASE_URL` and `DATABASE_URL_UNPOOLED` back and remove `MAINTENANCE_MODE` and
   `DATABASE_CA_CERT`. Otherwise the next deployment goes to Supabase again.
3. Check the shop, a sign-in and the newest enquiry.
4. Do not use the half-filled Supabase project again. Start the next attempt with a new one.

Vercel may stop using new deployments automatically after a rollback. Switch that back on afterwards.

## Reopened

New orders and enquiries exist only in Supabase. **Do not just switch back: they would disappear from the shop.**
First try to fix the problem on Supabase. If that is not possible:

1. ✋ `MAINTENANCE_MODE` = `on`, redeploy, wait five minutes.
2. Encrypted backup of Supabase.
3. ✋ In Neon, create a **new, empty database** in the same project. The old one stays as it is: the scripts refuse a Neon
   database that has rows, so nothing can be mixed or overwritten.
4. In `.env.migration`: `SOURCE_DATABASE_URL` = Supabase (session pooler), `TARGET_DATABASE_URL` = the new Neon database
   (unpooled). Remove `TARGET_POOLED_URL`. `DATABASE_CA_CERT` can stay.
5. Run:

   ```
   npx tsx scripts/supabase/migrate.ts --apply --allow-remote --rollback-to-neon
   npx tsx scripts/supabase/export-data.ts
   npx tsx scripts/supabase/import-data.ts --from <folder> --apply --allow-remote --rollback-to-neon
   npx tsx scripts/supabase/validate.ts --live
   ```
6. Only when it says "Ready": ✋ point `DATABASE_URL` and `DATABASE_URL_UNPOOLED` at the new Neon database, set
   `MAINTENANCE_MODE` = `shop`, redeploy, and check as in step 8 of the cutover.
7. ✋ Remove `MAINTENANCE_MODE`, redeploy. Change the privacy page back to Neon.

Administrators and customers who sign in with Supabase still can: sign-in does not depend on where the database is. If
Supabase itself is down, `scripts/admin-account.ts reset-link` gives an administrator a shop password again.

## Tested so far

The copy back into an empty database was practised on this computer on 2026-12-24 with 19,372 rows, all identical, and a
database that already had rows was refused. **Not tested:** Vercel's rollback, a real Neon database as the target, and
orders made after a cutover. Practise these on staging.
