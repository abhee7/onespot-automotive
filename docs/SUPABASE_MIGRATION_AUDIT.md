# Supabase migration audit (Phase 0)

Written 2026-12-24 on branch `feature/supabase-full-migration`, which starts from the open pull request for Supabase
sign-in (`feature/supabase-customer-accounts`, commit `2114a8a`). `main` was at `f042cc2`.

> **Since then (2026-12-24):** steps 1 and 2 of section 12, the maintenance switch and the way back are built and tested
> on a computer, see `SUPABASE_STAGING_REPORT.md`. The restricted login (`db-roles.sql`) is up to date again. No Supabase
> database, live setting or live data was touched. The text below is the audit as it was written.

**Nothing has been migrated.** This phase only read code, the local database, one local backup file and official
documentation. No code, database, environment variable or Supabase setting was changed.

Words used below: **Built** = the code exists and its tests pass. **Live** = it runs on the public website.
**Planned** = only described here.

## 1. Main findings

1. **The database itself is easy to move.** 38 models, about 31 MB, one trigger function, one sequence, no extensions
   and no Neon-specific SQL in any migration.
2. **Supabase would refuse to connect with today's setting.** Its servers use a certificate from Supabase's own
   authority. A handshake with the public London pooler (no sign-in) gave `SELF_SIGNED_CERT_IN_CHAIN`. The app requires
   full certificate checks for remote databases, so Supabase's CA certificate must be supplied. Checks must not be
   switched off instead.
3. **Tables could become public by accident.** Supabase publishes tables in `public` through its Data API. On existing
   projects the `anon` and `authenticated` roles get read and write rights to new tables, and row level security is off
   for tables made by other tools such as Prisma. Together that would expose customers, orders and password hashes to
   anyone holding the publishable key. Close this **before** any table or row is copied.
4. **Neon runs PostgreSQL 18.7.** The Supabase pages read do not state the version of new projects, but mention 17. The
   migrations already pass on 17 in CI. A full dump from 18 restored into 17 is not safe to rely on, so the plan is:
   schema from our migrations, then data only.
5. **Most of the sign-in work is already built** on the pull request branch, but not live. See section 4.
6. **Few accounts have to move.** The newest production backup (2026-12-23) holds 2 administrators, 0 customers and 0
   orders. There are no customer passwords to migrate. Count again before cutover.
7. **Both live administrators use `.demo` email addresses**, which cannot receive email. They need real addresses.
8. **There is no maintenance or read-only switch.** One is needed so nothing is written during the final copy.
9. **The Neon backup also has a `neon_auth` schema** (9 tables, 1 settings row, 0 users) made by Neon. No code uses it.
   It is not copied, and that is recorded here so it is not dropped silently.
10. **The free Supabase plan does not suit production.** Projects pause after a week without activity and there are no
    automatic backups. The free plan also allows only two active projects.

## 2. Current architecture

| Part | Today |
|---|---|
| App | Next.js 16.4.6, React 19.3, TypeScript strict, Tailwind v4, on Vercel in `lhr1` (London) |
| Database | Neon PostgreSQL 18.7 in `eu-west-2` (London); previews use a separate Neon database |
| Access | Prisma 7.10.1 with `@prisma/adapter-pg` 7.10.1 and `pg` 8.23.1; one client in `src/lib/db.ts` |
| Migrations | 19 in the repository, 17 applied in production. A production build runs `prisma migrate deploy`; previews skip it |
| Media | Cloudinary; evidence photos and videos of problem reports are private there |
| Admin sign-in | Own: bcrypt, authenticator codes, database sessions, roles, audit log |
| Customer sign-in | Not live. Built with Supabase Auth on the pull request branch |
| Rate limits | Upstash Redis when configured, otherwise the `RateLimit` table |
| Email | Resend for admin links and alerts; not configured on Vercel when last checked |

## 3. Database

### 3.1 Models and rows

Rows are from the production backup of 2026-12-23, counted in the file. No personal data was displayed.

| Group | Model (rows) |
|---|---|
| Administrators | User (2), AdminSession (0), MfaRecoveryCode (0), PasswordResetToken (0), AuditLog (10), RateLimit (1) |
| Catalogue | Category (11), Brand (24), Product (877), ProductVariant (454), ProductImage (1818), MediaAsset (0) |
| Motorcycles | MotorcycleBrand (30), Motorcycle (57), Compatibility (640) |
| Performance parts | PerformanceFitment (693), FitmentEvidence (1336), PerformanceFitmentChange (6268) |
| Customers and orders | Customer (0), Address (0), Order (0), OrderItem (0), Cart (0), CartItem (0) |
| Problem reports | Complaint (0), ComplaintEvidence (0), ComplaintNote (0) |
| Contact and content | Enquiry (3), Review (0), Modification (0), ModificationImage (0), StoreSetting (1) |
| History | InventoryLog (3), PriceChangeLog (2200) |
| Supplier import | CatalogueSource (2), SourceProduct (861), ImportBatch (23), ImportLog (4059) |

`Cart` and `CartItem` are not used by the code: the cart lives in the browser. They are still copied.

### 3.2 Relations

Generated from the local database, which has all 19 migrations. 52 foreign keys:

| Parent | Rows that point to it (what happens to them when the parent is deleted) |
|---|---|
| Brand | `Product.brandId` (link emptied) |
| Cart | `CartItem.cartId` (deleted too) |
| CatalogueSource | `ImportBatch.sourceId` (link emptied), `SourceProduct.sourceId` (refused) |
| Category | `Category.parentId` (refused), `Product.categoryId` (refused) |
| Complaint | `ComplaintEvidence.complaintId` (deleted too), `ComplaintNote.complaintId` (deleted too) |
| Customer | `Address.customerId` (deleted too), `Cart.customerId` (link emptied), `Enquiry.customerId` (link emptied), `Order.customerId` (refused) |
| ImportBatch | `ImportLog.batchId` (deleted too) |
| Modification | `ModificationImage.modificationId` (deleted too) |
| Motorcycle | `Compatibility.motorcycleId` (deleted too), `PerformanceFitment.motorcycleId` (link emptied) |
| MotorcycleBrand | `Motorcycle.brandId` (refused), `PerformanceFitment.manufacturerId` (refused) |
| Order | `Complaint.orderId` (refused), `InventoryLog.orderId` (link emptied), `OrderItem.orderId` (deleted too) |
| PerformanceFitment | `FitmentEvidence.fitmentId` (deleted too), `PerformanceFitmentChange.fitmentId` (deleted too) |
| Product | `CartItem.productId` (deleted too), `Compatibility.productId` (deleted too), `Enquiry.productId` (link emptied), `InventoryLog.productId` (refused), `OrderItem.productId` (link emptied), `PerformanceFitment.listingProductId` (link emptied), `PerformanceFitment.productId` (refused), `PriceChangeLog.productId` (refused), `ProductImage.productId` (deleted too), `ProductVariant.productId` (deleted too), `Review.productId` (deleted too), `SourceProduct.productId` (link emptied) |
| ProductVariant | `OrderItem.variantId` (link emptied), `PriceChangeLog.variantId` (link emptied) |
| SourceProduct | `ImportLog.sourceProductId` (link emptied), `PerformanceFitment.sourceRecordId` (link emptied) |
| User | `AdminSession.userId` (deleted too), `CatalogueSource.authorizedById` (link emptied), `Complaint.decidedById` (link emptied), `ComplaintNote.authorId` (link emptied), `Customer.userId` (link emptied), `FitmentEvidence.checkedById` (link emptied), `ImportBatch.userId` (link emptied), `InventoryLog.userId` (link emptied), `MfaRecoveryCode.userId` (deleted too), `PasswordResetToken.userId` (deleted too), `PerformanceFitment.verifiedById` (link emptied), `PerformanceFitmentChange.userId` (link emptied), `PriceChangeLog.userId` (link emptied) |

Links without a foreign key, on purpose: `AuditLog.actorId`, `ImportLog.productId`, `ImportLog.userId`,
`SourceProduct.duplicateOfId`, `PerformanceFitmentChange.batchId`, `User.authUserId`, `Customer.authUserId`.

### 3.3 Objects that a table copy would miss

| Object | Why it matters |
|---|---|
| Function `forbid_log_change()` and triggers `AuditLog_no_change`, `AuditLog_no_truncate` (`ENABLE ALWAYS`) | Make the audit log append-only. Made by a migration. They allow inserts, so the import works, but a wrong import **cannot be deleted** from that table |
| Sequence `order_number_seq` | Order numbers. Its value must be copied, or numbers could repeat |
| 23 enums, 135 indexes including keys | Made by the migrations |
| Check constraints | There are none. Limits such as ratings 1 to 5 are enforced by the app |
| Extensions | None beyond `plpgsql` |

`prisma migrate diff` does not see the triggers, the function or the sequence value. They need their own check.

### 3.4 Are the migrations safe on an empty Supabase database?

Yes, as far as reading and CI show; staging must confirm it. CI applies all of them to an empty PostgreSQL 17 on every
push. Four also change data (`shop_by_bike`, `catalogue_import`, `real_data_defaults`, `variant_stock_total`); on an
empty database those steps match no rows. **Apply every migration first and import afterwards**, otherwise
`catalogue_import` would mark every product published and approved.

### 3.5 How the code uses the connection

- The website only needs what a transaction pooler offers: locks and `SET TRANSACTION` stay inside transactions, and
  there is no `LISTEN`, no advisory lock and no session setting. `prisma migrate` does need a session connection.
- The installed driver sends unnamed statements unless a name generator is configured, and none is. That is why it should
  work through a transaction pooler. Supabase still recommends `pgbouncer=true`; Prisma's own advice is mixed. Confirm
  on staging.
- Each server instance may open **10** connections and waits **without a limit** for a free one. Supabase's smallest
  sizes allow 60 database and 200 pooler connections, with a default pool of 15. Planned: at most 5 per instance and a
  connection timeout. Not 1: pages run queries in parallel.
- Some imports use transactions of up to 120 seconds. Check Supabase's statement timeout on staging.

## 4. Sign-in today and what is already built

| Flow | State |
|---|---|
| Admin: password, then authenticator or recovery code, then a database session | **Live** |
| Admin: "Forgot password" by email | Built; sends only when an email service is configured |
| Admin password kept in Supabase, by invitation only | **Built**, not live. The real email step has not been completed yet |
| Customer: create, confirm email, sign in and out, forgotten password, renewal, protected pages, own orders | **Built**, not live. Browser-tested against a stand-in; the real service only for sign-up requests and refusals |
| Guest checkout | **Live**, unchanged |

Identity rules already in the code:

- `User.authUserId` and `Customer.authUserId` are optional, unique and separate. Existing ids never change.
- A link is made only after someone used a one-time link sent to that address, never because two emails match.
- An administrator also needs an invitation less than 24 hours old. Signing up can never give a role.
- Roles are read from `User.role` in our database. Supabase metadata is never used for access.
- The session cookie cannot be read by scripts, and the browser never talks to Supabase.

### Where the request and the current code differ

| Request | Finding | Recommendation |
|---|---|---|
| A Supabase **browser client** | None exists: every step runs on the server and the content security policy blocks the browser from reaching Supabase | Leave it out. No feature needs it, and adding it would put session tokens within reach of scripts |
| Administrator sign-in with Supabase | Built for the password only | Keep the shop's own second factor, sessions and roles. The Supabase MFA pages do not mention recovery codes, and its time limits on sessions need the Pro plan |
| Follow the current SSR guide | The guide uses `getClaims()`; we use `getUser()`, which asks Supabase every time | Keep `getUser()`: a session ended elsewhere stops at once |

## 5. Security controls that must survive

| Control | Where |
|---|---|
| Second factor for roles that see customers, money or accounts (mandatory until 2026-12-26, now optional by the owner's decision) | `src/lib/auth/permissions.ts` (`mfaRequired`), `guards.ts` |
| Authenticator secrets encrypted and bound to the user id; a code works once | `src/lib/auth/crypto.ts`, `totp.ts` |
| Recovery codes stored as keyed hashes, used once | `src/services/admin/security.ts` |
| Sessions: 8 hours, 45 minutes idle, 15 minutes to enter the second factor, revocable | `src/lib/auth/session.ts` |
| Confirming again after 10 minutes for risky actions | `guards.ts`, `src/actions/admin/result.ts` |
| Permissions checked in every page, action and route; last Super Admin protected | `guards.ts`, `src/services/admin/security.ts` |
| Append-only audit log | database triggers, `src/lib/audit.ts` |
| Limits on sign-in, codes, links and uploads, shared by all servers | `src/lib/rate-limit.ts` |
| Same-origin checks, content security policy with nonce, secure cookies | `src/proxy.ts`, `next.config.ts` |
| Encrypted database connection with certificate check | `src/lib/db.ts` |
| Database scripts refuse remote databases by default | `scripts/security/*` |

**Two keys must be identical before and after the move.** Authenticator secrets are encrypted with `MFA_ENCRYPTION_KEY`,
or with a key made from `AUTH_SECRET` when that is empty, and tied to the user id. If a key or an id changes, every
authenticator stops working. Staging must use different keys, so copied authenticators do not work there.

**`scripts/security/db-roles.sql`** (a restricted database login, never applied) is out of date. It lacks the three
problem-report tables and the new sign-in columns, and mentions Neon. It must also be adapted if row level security is on.

## 6. Data API and row level security

The app needs no Data API: only server code reads the database, through Prisma. Proposed, in this order:

1. Switch the Data API off in both projects before the first migration, and turn off automatic exposure of new tables.
2. Add a migration that enables row level security on every table, **without policies**. That denies everyone who is not
   the table owner or allowed to bypass it. Prisma connects as the owner, so the website keeps working.
3. Revoke all rights of `anon` and `authenticated` on tables, sequences and functions, only where those roles exist, so
   the same migration also runs locally, in CI and on Neon.
4. Test with the real publishable key that no table can be read or written.

Customer policies would be needed only if a browser client is added later. Today ownership is enforced on the server:
every order query filters by the signed-in customer, with tests.

## 7. Files to change

| Phase | Files |
|---|---|
| 1 Setup | `docs/SUPABASE_SETUP.md` (new); `docs/SUPABASE-ACCOUNTS.md` folded into it |
| 2 Database | `src/lib/db.ts` (certificate, connection limit, timeout), `prisma.config.ts`, `.env.example`, `scripts/security/db-target.ts`, `backup-encrypt.ps1` and `migrate-production.mjs`, `db-roles.sql`; one new migration (row level security); new `scripts/supabase/*` |
| 2 Scripts with their own connection | `scripts/admin-account.ts`, `cleanup-demo.ts`, `catalogue-sync.ts`, `scripts/powertronic/import.ts` and `import-images.ts`, `scripts/race-dynamics/apply-price-list.ts`, `image-report.ts` and `publish-ready.ts`, `prisma/seed.ts`, `prisma/sync-brands.ts` |
| 3 Data | `scripts/supabase/export`, `import`, `compare`, `verify` (new); `docs/SUPABASE_DATA_MIGRATION.md` (new) |
| 4 to 6 Sign-in | Mostly built: `src/lib/account/*`, `src/lib/auth/admin-password.ts`, `src/services/account.ts`, `src/services/admin/supabase-admin.ts`, `src/actions/account.ts`, `src/actions/admin/auth.ts`. Open: finish the real email test, move the two live administrators |
| 7 Cloudinary | **None** |
| 9 Tests | `tests/security.test.ts`, `tests/auth-core.test.ts` (connection rules); new tests for the scripts, the Data API and the maintenance switch; `.github/workflows/ci.yml` (comment only) |
| 10 Cutover | Maintenance switch (new; checked in `src/proxy.ts`), `src/content/policies.ts` (the privacy page names Neon as the database), cutover and rollback documents |
| 11 Documents | `README.md`, `docs/ARCHITECTURE.md`, `ENVIRONMENT_SETUP.md`, `PRODUCTION_DEPLOYMENT.md`, `PRODUCTION-SECURITY-CHECKLIST.md`, `PRODUCTION-READINESS-CHECKLIST.md` |

Storefront pages, admin pages and `prisma/schema.prisma` models need no change for the database move.

## 8. Environment variables

| Variable | Change |
|---|---|
| `DATABASE_URL` | Supabase transaction pooler, port 6543, `sslmode=verify-full` |
| `DATABASE_URL_UNPOOLED` | Supabase session pooler, port 5432. The direct address is IPv6 only without a paid add-on |
| `DATABASE_CA_CERT` | New and optional: Supabase's CA certificate (public, not a secret). Final form decided in Phase 2 |
| `DATABASE_POOL_MAX` | New and optional: connections per server instance |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Needed for sign-in; a different project per environment |
| `CUSTOMER_ACCOUNTS` | Already in the code; stays off until customers can receive email |
| `MAINTENANCE_MODE` | New: pauses orders, forms and the admin during the final copy |
| `AUTH_SECRET`, `MFA_ENCRYPTION_KEY` | **Unchanged in production**, different in staging |
| `CLOUDINARY_*` | Unchanged |

No Supabase secret or service-role key is needed anywhere. The code refuses one in `SUPABASE_PUBLISHABLE_KEY`.

## 9. Migration risks

| # | Risk | Effect | Answer |
|---|---|---|---|
| 1 | Tables reachable through the Data API | Leak of customer data and password hashes | Section 6, before any data arrives |
| 2 | Certificate not trusted | Website cannot reach the database, or checks get switched off | Supply the CA certificate; keep the refusal of weaker settings |
| 3 | Orders written to Neon during or after the final copy | Lost orders | Maintenance switch, then compare counts while it is on |
| 4 | Going back after new orders exist in Supabase | Those orders are missing in Neon | Decide within the maintenance window; later only with a reverse copy |
| 5 | A key or user id changes | All authenticators stop working | Section 5; test one authenticator before opening the site |
| 6 | Wrong rows in `AuditLog` cannot be removed | Import cannot simply be repeated | Insert only missing ids; practise on staging; start from a new empty project if it goes wrong |
| 7 | `order_number_seq` not copied | Order numbers repeat or fail | Copy it and check it against the highest order number |
| 8 | Too many connections | Pages fail under load | Limits per instance, session pooler for scripts only |
| 9 | Free plan pauses, or has no backups | Shop offline; data cannot be recovered | Paid plan for production; keep our own encrypted backups |
| 10 | Built-in email: about 2 an hour, team members only | Customers cannot confirm or recover accounts | Email service (SMTP) before customer accounts open |
| 11 | Database and sign-in both at Supabase | One outage stops both | Keep the `reset-link` way back to a shop password |
| 12 | The Neon connection on Vercel may manage `DATABASE_URL` itself | It may not be editable, or disconnecting may remove it | Check in the dashboard first; never delete the Neon store |
| 13 | Preview builds skip migrations | A preview fails when its database lacks new columns | Migrate the staging database on purpose, separately |
| 14 | Staging gets real personal data | More places to protect | Today only enquiries and the two administrators; same protection as production |
| 15 | Three branches touch checkout and policies | Conflicts with the order-email pull request (4 shared files) | Merge in an agreed order |

## 10. Order of the data copy

Copy all tables in one consistent read of Neon. Parents first:

1. `User`, `Category` (parents before children), `Brand`, `MotorcycleBrand`, `StoreSetting`, `MediaAsset`, `Modification`, `AuditLog`
2. `Customer`, `Product`, `Motorcycle`, `CatalogueSource`, `ModificationImage`, `MfaRecoveryCode`, `AdminSession`, `PasswordResetToken`
3. `Address`, `Order`, `Cart`, `ProductVariant`, `ProductImage`, `Compatibility`, `Review`, `Enquiry`, `SourceProduct`, `ImportBatch`
4. `OrderItem`, `CartItem`, `Complaint`, `InventoryLog`, `PriceChangeLog`, `PerformanceFitment`, `ImportLog`
5. `ComplaintEvidence`, `ComplaintNote`, `FitmentEvidence`, `PerformanceFitmentChange`
6. The value of `order_number_seq`

Handled differently, and always listed in the report:

- `RateLimit`: not copied. Counters expire within hours.
- `AdminSession`: copied as history, open sessions marked ended. Everyone signs in again.
- `PasswordResetToken`: copied, unused links marked used.
- `_prisma_migrations`: written by Prisma itself on the new database.
- `neon_auth`: not copied (finding 9).

The source may have older tables than the target. New columns are optional or have defaults, so old rows still fit.
Checks stop the process on any difference: row counts per table, a fingerprint per table, orphaned links, duplicate
unique values, the sequence, triggers and enums, all Cloudinary addresses and ids, and price and publication states.

## 11. Rollback

- **Before cutover** nothing needs undoing: production still uses Neon.
- **During the maintenance window:** return to the previous Vercel deployment, which keeps its old settings and so uses
  Neon again. Nothing is lost, because nothing could be written.
- **After reopening:** every new order exists only in Supabase. Going back then means maintenance mode, copying the new
  rows back to Neon, checking them, and only then switching. This reverse copy must be practised on staging.
- Neon stays connected and untouched until the owner says in writing that it may go.

## 12. Proposed sequence

| Step | Work | Needs from the owner |
|---|---|---|
| 1 | Setup guide | Staging project; Data API switched off |
| 2 | Connection, certificate, limits, row level security migration, `scripts/supabase/*`, tests | Nothing. Built and tested locally first |
| 3 | Apply migrations to staging, then check | Staging connection strings, typed into the local `.env` by the owner |
| 4 | Copy a production backup into staging, then compare | Yes to using real data in staging |
| 5 | Finish the sign-in tests with real emails | Opening the emails and scanning the code |
| 6 | Maintenance switch, reverse copy, staging report | Vercel preview settings |
| 7 | Practise the full cutover and the way back | A look at staging |
| 8 | Production | Separate, explicit approval for each change |

Steps 1 and 2 can start now. The pull requests for sign-in and order emails should be settled before step 8.

## 13. Supabase dashboard settings (for the owner)

Both projects, in London (`eu-west-2`):

- [ ] Data API: **off**. Automatic exposure of new tables: **off**
- [ ] Database: enforce SSL; download the CA certificate
- [ ] Authentication: email only, confirmation required, link lifetime 1 hour or less, password length 12 or more
- [ ] Site URL and the three email templates, as in `docs/SUPABASE-ACCOUNTS.md`
- [ ] Two-factor on the Supabase account itself

Production also needs a paid plan (Pro was listed from $25 a month, one small database included), which adds daily
backups, no pausing and a check against leaked passwords, and its own email service.

**Two projects, not three:** the project already used for the local sign-in test can become staging. Production then gets
a new, clean project, which also stays within the free plan's limit until production is upgraded.

## 14. Not known yet

- PostgreSQL version and region of the existing Supabase project.
- Whether `MFA_ENCRYPTION_KEY` is set in Vercel production, and whether an authenticator is already in use there.
- Whether Vercel allows editing the database variables that came with the Neon connection.
- Whether Supabase's transaction pooler needs `pgbouncer=true` with this driver.
- Anything written to production after the backup of 2026-12-23.

## 15. How this was checked

- Read: `package.json`, the schema, all migrations, `src/lib/{db,audit,rate-limit}`, `src/lib/auth`, `src/lib/account`,
  `src/proxy.ts`, sign-in actions and services, media storage, seed and operations scripts, Vercel and CI settings.
- Searched the whole of `src`, `scripts` and `prisma` for database clients, raw SQL, transactions, settings, Cloudinary
  and Supabase use. Not every storefront and admin page was read line by line.
- Counted in the local database and in the local production backup file. Production itself was not contacted.
- Tests at this commit, run on 2026-12-23: 1,772 passed, 6 skipped; type check and lint clean. Not run again in this
  phase, because no code changed.
- Supabase documentation: database/prisma, connecting-to-postgres, pooling-and-limits, ssl-enforcement,
  securing-your-api, server-side auth for Next.js, auth-mfa, auth-smtp, sessions, password-security, backups,
  compute-and-disk, regions, migrating-to-supabase/postgres, production-checklist, pricing. Prisma: PgBouncer page.
