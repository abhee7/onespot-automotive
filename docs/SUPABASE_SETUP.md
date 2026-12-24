# Setting up Supabase

For the owner. Two projects are needed: **staging** (to practise) and **production** (the real shop). Do staging first.
Nothing here changes the live shop, which keeps using Neon until the steps in `SUPABASE_PRODUCTION_CUTOVER.md`.

Everything in `<angle brackets>` is a placeholder. Never put a password or key in a chat, an email or a commit.

## 1. The projects

| | Staging | Production |
|---|---|---|
| Project | The one already used for the local sign-in test | A new, empty one |
| Plan | Free is enough. It pauses after a week without use | Paid. The free plan pauses and has no automatic backups |
| Region | London (`eu-west-2`), next to the Vercel servers | London (`eu-west-2`) |
| Data | A copy, only with the owner's yes | The real data, at the cutover |

The region cannot be changed later. If the existing project is not in London it still works for staging, only slower.

When creating the production project, let Supabase generate the database password and keep it in a password manager.
Switch on two-factor sign-in for the Supabase account itself: it can read everything.

## 2. Close the public door first

Supabase can publish tables on the internet through its Data API. The shop does not use it.

1. **Project Settings → Data API**: switch it **off**.
2. If you see "Automatically expose new tables", switch that **off** too.

Our own migration is a second lock: it refuses every row to the public roles, in every table.

## 3. Database connection

1. **Database Settings → SSL Configuration**: switch on "Enforce SSL" and download the certificate.
2. Turn the certificate into one line. It is public, not a secret:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("<path to the downloaded .crt file>")) | Set-Clipboard
   ```
3. Press **Connect** at the top of the project and copy two addresses:

   | For | Which one | Port |
   |---|---|---|
   | `DATABASE_URL` (the website) | Transaction pooler | 6543 |
   | `DATABASE_URL_UNPOOLED` (migrations and scripts) | Session pooler | 5432 |

   Do not use "Direct connection": it needs IPv6 or a paid add-on.
4. Add the ending to both. Characters such as `@ : / ? #` in the password must be written as `%40 %3A %2F %3F %23`.

   ```
   postgresql://postgres.<project ref>:<password>@<pooler host>:6543/postgres?sslmode=verify-full
   postgresql://postgres.<project ref>:<password>@<pooler host>:5432/postgres?sslmode=verify-full
   ```

The shop refuses `sslmode=disable` and `sslmode=no-verify`. "SELF_SIGNED_CERT_IN_CHAIN" means `DATABASE_CA_CERT` is
missing; never fix that by weakening `sslmode`.

Each running copy of the website opens at most 5 connections (`DATABASE_POOL_MAX`). Raise it only if pages report
connection timeouts and the pool size in Supabase allows it.

## 4. The scripts on your computer

Create a file named `.env.migration` in the project folder. Git ignores it.

```
TARGET_DATABASE_URL="<session pooler address, port 5432>"
TARGET_POOLED_URL="<transaction pooler address, port 6543>"
DATABASE_CA_CERT="<the one-line certificate>"
```

Then, for staging:

```powershell
npx tsx scripts/supabase/check-connection.ts
```
```powershell
npx tsx scripts/supabase/migrate.ts --apply --allow-remote
```
```powershell
npx tsx scripts/supabase/verify-schema.ts
```
```powershell
npx tsx scripts/supabase/check-data-api.ts
```

The last one tries to read every table with the public key in `.env` (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`), so
these must belong to the same project. Every table must be refused. Run it **after** the migrations: on an empty project
it passes without proving anything.

Copying the data is described in `SUPABASE_DATA_MIGRATION.md`.

## 5. Sign-in

`SUPABASE-ACCOUNTS.md` has the full steps for email, links and administrators. In short:

| Setting | Value |
|---|---|
| Providers | Email only. "Confirm email" on, password length 12 or more, everything unused off |
| Site URL | Staging: the preview address. Production: the shop's address. No slash at the end |
| Redirect URLs | None needed: the emails link to `<Site URL>/account/set-password` |
| Email verification and password recovery | The three email templates in `SUPABASE-ACCOUNTS.md` |
| Email service (SMTP) | Needed before customers can use accounts. The built-in one sends about 2 an hour, to team members only |
| Two-factor for administrators | **Nothing to set in Supabase.** The shop keeps its own authenticator codes and recovery codes |
| Leaked password protection, session limits | Paid plan only. Switch the first one on in production |

## 6. Keys

| Key | Use |
|---|---|
| Project URL and **publishable** key | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` |
| Secret key, `service_role` key | **Nowhere.** The shop refuses them |

## 7. Vercel

Vercel → Project → Settings → Environment Variables. Do this for **Preview** (staging) now. Production only at the cutover.

| Variable | Preview (staging) | Production, at the cutover |
|---|---|---|
| `DATABASE_URL` | Staging, port 6543 | Production, port 6543 |
| `DATABASE_URL_UNPOOLED` | Staging, port 5432 | Production, port 5432 |
| `DATABASE_CA_CERT` | One-line certificate | One-line certificate of that project |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Staging | Production |
| `CUSTOMER_ACCOUNTS` | `on` to test | Empty until the email service works |
| `AUTH_SECRET`, `MFA_ENCRYPTION_KEY` | **New** values | **Do not touch.** A change breaks every authenticator |
| `MAINTENANCE_MODE` | Empty | Used during the cutover |
| `CLOUDINARY_*` | Unchanged | Unchanged |

- The Neon connection in Vercel Storage may manage `DATABASE_URL` itself. If the value cannot be edited, stop and ask.
  Do **not** remove the Neon store.
- Preview builds never change a database. Run `migrate.ts` for staging yourself when a branch has new migrations.
- With different staging keys, copied authenticators do not work there. Reset them on staging with
  `scripts/admin-account.ts reset-mfa`.

## Status

| Part | State |
|---|---|
| Connection with certificate, limits, closed tables, scripts | Built and tested on this computer |
| Staging project reachable by the scripts | **Not done**: needs `.env.migration` |
| Production project | **Not created** |
