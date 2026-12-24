# Moving the live shop to Supabase

**A plan, not carried out.** Every step marked ✋ changes the live shop and needs the owner's explicit yes at that moment.
Neon stays connected and unchanged throughout.

## Before the day

- [ ] `SUPABASE_STAGING_REPORT.md` is complete, including one practice run of this page and of the way back
- [ ] The code is live on Neon first (✋ merge and deploy, after a backup). Its new migrations then run there, so both
      databases have the same structure
- [ ] The live administrators have real email addresses, and at least one has a working authenticator
- [ ] Production project ready as in `SUPABASE_SETUP.md`: paid, London, Data API off, SSL enforced
- [ ] `.env.migration` points at the production project: `migrate.ts --apply --allow-remote`, `verify-schema.ts`,
      `check-connection.ts` and `check-data-api.ts` all pass
- [ ] `import-data.ts` **without `--apply`** passes with a fresh export. Never keep a practice copy in the production
      project: the audit log cannot be emptied
- [ ] It is known whether Vercel lets you edit `DATABASE_URL` (the Neon connection may manage it)
- [ ] Skew Protection in Vercel is off, or old pages could still send orders to the previous version
- [ ] The current values of `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are in the password manager
- [ ] A commit is ready that names Supabase instead of Neon in the privacy page (`src/content/policies.ts`)
- [ ] A quiet hour is chosen. Pages stay readable; orders and forms pause

## On the day

1. Encrypted backup of Neon with `scripts/security/backup-encrypt.ps1`.
2. ✋ Vercel, Production: `MAINTENANCE_MODE` = `on`, then redeploy. Check: the bar shows, a contact form is refused,
   `/admin/login` answers 503.
3. Wait five minutes, so requests that were already running can finish.
4. `export-data.ts` with Neon as the source.
5. `import-data.ts --from <folder> --allow-remote`, then again with ✋ `--apply`.
6. `validate.ts --live`. It reads Neon **again**, so it also proves that nothing was written since step 4.
   **Not "Ready"? Stop and go back** (see below).
7. ✋ Vercel, Production: the two Supabase addresses, `DATABASE_CA_CERT`, and `MAINTENANCE_MODE` = `shop`. Do not touch
   `AUTH_SECRET` or `MFA_ENCRYPTION_KEY`. Redeploy.
8. Check with customers still paused:
   - [ ] Shop, search, product pages and pictures
   - [ ] Admin sign-in with an **existing authenticator**. If the code is refused, a key changed: go back
   - [ ] Product counts and enquiries in the admin are the same as before
   - [ ] The Supabase dashboard shows connections, and Vercel's log shows no database errors
9. ✋ **Last point at which going back loses nothing.** Remove `MAINTENANCE_MODE`, include the privacy page commit, redeploy.
10. Check that a cart gets its prices, and that an enquiry sent by the owner arrives in the admin.
11. Delete the export folder. Make a first encrypted backup of Supabase
    (`backup-encrypt.ps1 -Schema public`, with `PGSSLROOTCERT` set to the certificate file).

## Go back immediately when

- `validate.ts` finds any difference
- an existing authenticator code is refused
- pages fail or time out and the cause is not found quickly
- any table answers in `check-data-api.ts`

How: `SUPABASE_ROLLBACK.md`.

## In the days after

- Watch errors, connections and database size daily for the first week.
- Previews keep using staging.
- Keep Neon at least 30 days. Deleting it is a separate decision, in writing, after a tested Supabase backup.
- Rotate the Neon password only after that decision: the way back needs it.
