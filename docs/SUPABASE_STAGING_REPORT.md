# Staging report

**The data copy works on a real Supabase project. Sign-in, emails and a preview deployment are still untested.**

## On Supabase itself, 2026-12-25

The staging project (free plan, PostgreSQL 17.12, Seoul). The source was the live Neon database, read in one read-only
transaction. The live shop was not changed and still runs on Neon.

| Check | Result |
|---|---|
| Session pooler (5432) and transaction pooler (6543), encrypted, with Supabase's own certificate | Connected |
| `pgbouncer=true` in the address | Not needed: 40 queries at once and 5 transactions worked without it |
| Statement timeout, connections | 2 minutes, at most 60 |
| All migrations as Supabase's `postgres` user | Applied; `verify-schema.ts` found nothing wrong |
| Rehearsal, then the copy: 19,377 rows | Every value identical, 19 seconds each |
| The same copy a second time | 0 rows added |
| `validate.ts` | Ready: structure, links, totals, rows and values |
| `check-data-api.ts` with data in all 39 tables | Every table refused the public key |
| The built shop on this computer, using the Supabase copy | Home, shop, search, product, cart, sign-in pages and sitemap answered; 737 products, pictures shown |
| 30 pages at once | All answered, no errors, but it took 25 seconds |

The slow result was measured from India to a database in Seoul, with a round trip of about a third of a second, so it says
little about the live shop. It does show that distance matters: **the production project must be in London**, next to the
website's servers, and the load test must be repeated there.
## Rehearsal on this computer, 2026-12-24

A throwaway PostgreSQL 18.4 server was set up like Supabase: its own certificate authority, encrypted connections only,
the three public roles with their automatic rights, and an owner that is not a superuser. The source was the production
backup file of 2026-12-23. The live database was not contacted.

| Check | Result |
|---|---|
| Certificate: missing or wrong | Refused, by the website's driver and by Prisma |
| Certificate: right | Connected with TLS 1.3 |
| All 20 migrations on an empty database | Applied. No difference with `schema.prisma` |
| Copy of 37 tables, 19,372 rows | Every value identical |
| The same copy a second time | 0 rows added |
| Links between tables (52), order totals and numbers | No problems |
| Published products (737), approved prices (873), Cloudinary pictures (1,805) | Same before and after |
| `anon`, `authenticated`, `service_role`: read or change tables | Permission denied |
| `anon` after a grant made by mistake | Sees 0 of 2 users |
| A new table made later | No rights for the public roles |
| The way back, into a second empty database | Every value identical |
| Way back into a database that has rows | Refused |
| The built shop on the copied database, 30 pages at once | All answered normally |
| Maintenance switch in the built shop | Pages work; forms, accounts and the admin are paused. `shop` leaves the admin open |
| Encrypted backup of one schema, and its restore | Row counts identical |
| Restricted database login (`db-roles.sql`) | Reads work; deleting logs or changing emails is refused |
| Automated tests | 1,803 passed, none skipped |

Failures tried on purpose, each of which undid or refused the whole copy: a different value, an extra row, a changed
export file, a missing migration, an open table, a wrong password.

## Still to test on the staging project

- [x] Connection through the real poolers, and whether `pgbouncer=true` is needed
- [x] PostgreSQL version and statement timeout of the project
- [x] Migrations as Supabase's `postgres` user
- [x] `check-data-api.ts` with tables present
- [ ] The Data API switched off in the dashboard (second lock; the tables already refuse it)
- [x] The copy with real data and `validate.ts`
- [ ] A preview deployment on staging: shop, search, cart, guest checkout, enquiry, order lookup, photo upload
- [ ] Admin: password, authenticator, recovery code, "Forgot password", each role, ending sessions, activity log
- [ ] Customer: create, confirm by real email, sign in and out, reset, own orders only (needs an email service first)
- [ ] An invited administrator who chooses the password from the real email (needs an email service first)
- [ ] Load, from the website's servers to a database in London
- [ ] The full cutover and the way back, once each

## Not proven yet

Speed between London servers, and real emails. Supabase does not let the email texts be changed before an email service
(SMTP) is set up, and its standard links do not work with this shop.
