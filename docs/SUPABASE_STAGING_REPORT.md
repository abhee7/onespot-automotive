# Staging report

**The real staging test has not happened yet.** It needs the staging connection strings, which only the owner can enter.
Below: what was tested on this computer, and what must still be tested on Supabase itself.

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

- [ ] Connection through the real poolers, and whether `pgbouncer=true` is needed (`check-connection.ts`)
- [ ] PostgreSQL version and statement timeout of the project
- [ ] Migrations as Supabase's `postgres` user
- [ ] `check-data-api.ts` with tables present, with the Data API off
- [ ] The copy with real data (needs the owner's yes) and `validate.ts`
- [ ] A preview deployment on staging: shop, search, cart, guest checkout, enquiry, order lookup, photo upload
- [ ] Admin: password, authenticator, recovery code, "Forgot password", each role, ending sessions, activity log
- [ ] Customer: create, confirm by real email, sign in and out, reset, own orders only
- [ ] An invited administrator who chooses the password from the real email
- [ ] Load: pages in parallel without connection timeouts
- [ ] The full cutover and the way back, once each

## Not proven by the rehearsal

A local server is not a pooler. Behaviour through the transaction pooler, speed between London servers, and real emails
can only be seen on staging.
