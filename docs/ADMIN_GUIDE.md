# Admin Guide — Onespot Automotive

Sign in at `/admin/login` with your own account, then enter the 6-digit code from your authenticator app if you switched two-factor sign-in on (recommended). Each person
has one role; what each role may do is listed in **Settings → Security → Roles**. **Super Admin** = everything,
including administrator accounts and the audit log; **Admin** = everything except those; **Staff** = the day-to-day
work (catalogue, stock, orders, enquiries) without settings, price approval or imports; the narrower roles (Inventory,
Order, Content Manager, Support) see only their part. See *Security* at the end of this guide.

## Daily workflow: from supplier catalogue to a published product

### 1. Catalogue import (`Admin → Catalogue import`)
- **Source card** — Red Rooster Performance, staged count, last batch, and the recorded content authorisation
  (images/descriptions). Only Admins can edit authorisation; every change is logged.
- **Sync from extract** — reads `data/red-rooster-products.json` into the staging list. Safe to repeat; it never
  overwrites products you have edited (changes appear as *conflicts* instead).
  To refresh the extract itself, a developer runs `npx tsx scripts/red-rooster/extract.ts` (polite, robots-compliant).
- **Tabs** — Discovered · Extracted · Needs review · Image permission pending · Ready to import · Imported ·
  Published · Failed · Duplicates · (More → Archived). Search by title/handle/SKU, filter by review flag.
- **Preview** (click a row) — source data on the left (description, specs, variants with *source* prices,
  images), the Onespot preview on the right (category, brand, SKU, matched motorcycles with evidence), plus
  duplicate and conflict panels.
- **Bulk actions** — Import selected / Import all ready (creates **drafts** — nothing goes live), Publish /
  Unpublish / Archive (imported rows), *Upload authorised images* (needs Cloudinary).
- **Export** — CSV/JSON of the current tab, or *Products export* (source vs Onespot pricing).
- **Batches / Activity log** — every sync, import, upload and publish with counts, errors and who ran it.

### 2. Review the product (`Admin → Products`, filter *Needs review* or *Draft*)
Open a product and work through the panels:
1. **Details** — confirm name, category (watch `category_guess`), description. Products flagged
   `description_has_claims` contain performance/legal wording (HP, dB, "legal") — keep only claims you can stand behind.
2. **Pricing** — enter the **Onespot selling price** (and MRP if you show a discount). *Use source price as starting
   point* copies the supplier's published price as a suggestion only. Optional: purchase cost (only if supplied by
   the supplier), GST % (only if verified). Switch on **Price approved**. Every change is recorded in *Price history*.
   **Bulk option (Admin only):** in *Products* or *Catalogue import*, select products → **Approve source price**. It
   sets each variant's Onespot price to the supplier's published price, MRP to the supplier's compare-at price when
   higher, and marks the price approved. It skips products that are already approved or where you set a price
   yourself (listed with the reason), refuses products where an active variant has no source price, and logs every
   change with the note *"Bulk: approved source price as Onespot price"*. Approving a price does not publish anything.
3. **Variants** — finishes/fitment options from the source. Set each variant's price/stock, deactivate any you don't
   sell. Source variants can be deactivated but not deleted.
4. **Images** — badges show the rights state. *Upload authorised images to Cloudinary* copies the supplier photos
   you are licensed to use; or upload your own photos. Only **Uploaded** images appear on the website.
5. **Compatibility** — imported fitment is **Unverified** with the source text as evidence. Switch **Verified** only
   after physically confirming fitment. Add/remove motorcycles as needed.
6. **Publish** — the checklist must be all green (approved price > 0, at least one uploaded image, description,
   category). Then *Publish*. *Unpublish* removes it from the site instantly; *Archive* retires it.

### 3. Motorcycles (`Admin → Motorcycles`)
Models created by the importer are **inactive** with an amber *Needs review — confirm production years* pill. Set
the correct years, then activate — only active models appear in Shop by Bike.

## Other modules
Overview (KPIs incl. *Awaiting review*, *Published products*, *Ready to import*; live auto-refresh) · Orders (status,
cancel → restock) · Customers · Enquiries · Inventory (adjust stock, logs) · Categories · Brands (logo wall order) ·
Modifications (build portfolio) · Reviews · Media library · Settings (business info, WhatsApp, announcement bar,
shipping rules; Admin only).

## Rules of thumb
- Never publish a price you haven't approved; the website only ever shows Onespot prices.
- Never mark fitment *Verified* without checking it on the bike.
- Supplier descriptions/photos are used under the authorisation recorded on the source card — keep the written
  permission on file. The website must not claim Onespot is an official dealer unless that is confirmed in writing.
- The checkout is still **demo** (no payments) until Razorpay is integrated — see `docs/PRODUCTION_DEPLOYMENT.md`.

## Security

### Becoming the first Super Admin (owner, once)
Nobody is Super Admin until you make yourself one. On your computer, with the production `DATABASE_URL_UNPOOLED` in
`.env` (or set in the window), run:

```powershell
npx tsx --conditions=react-server scripts/admin-account.ts list                                  # who has access
npx tsx --conditions=react-server scripts/admin-account.ts make-super --email you@example.com    # shows the plan only
npx tsx --conditions=react-server scripts/admin-account.ts make-super --email you@example.com --apply --allow-remote
```

The tool shows the database host (never the full address), writes nothing without `--apply`, needs `--allow-remote` for
a database that is not on your computer, signs the account out everywhere and records the change in the audit log.
On a brand-new database the seed makes the first account Super Admin by itself.

### Setting up two-factor sign-in
Required for every role that can see customers, orders or money, and for anyone who manages accounts.
1. Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, 1Password, Authy …).
2. Sign in with your password. The admin shows a QR code: scan it in the app (or type the key shown under it).
3. Enter the 6-digit code from the app. Two-factor sign-in is now on.
4. You are shown **10 recovery codes once**. Print them or save them in a password manager, away from your phone. Each
   works one time instead of a code from the app.

From then on every sign-in asks for the current code. A code works only once, so if it is refused, wait for the next.
**Settings → Security → My account** shows your devices (sign out any you do not recognise), your sign-in history, and
lets you change your password or make new recovery codes (the old ones stop working).

### Lost or new phone
- **You still have a recovery code:** sign in with a recovery code instead of the app code (this sends a security
  alert), then make new recovery codes in Settings → Security → My account. To move the authenticator itself to the new
  phone, switch two-factor sign-in off there and set it up again, or ask a Super Admin to reset it (below).
- **No phone and no recovery codes:** another Super Admin opens **Settings → Security → Administrators**, chooses your
  account and **Reset two-factor sign-in**. Your password alone then opens the account until you set up a new authenticator.
- **You are the only Super Admin:** run
  `npx tsx --conditions=react-server scripts/admin-account.ts reset-mfa --email you@example.com --apply --allow-remote`.

### Forgotten password
"Forgot password" on the sign-in page emails a link valid for 30 minutes (only when email is set up:
`RESEND_API_KEY`, `EMAIL_FROM`). Otherwise a Super Admin creates a one-time link under **Administrators → Create a
password link** (valid 2 hours; the set-up link for a new account lasts 24 hours), or the owner runs `scripts/admin-account.ts reset-link --email … --apply`. Setting a
new password signs the account out everywhere; two-factor sign-in stays on. Passwords need 12 or more characters and
must not be a common or published password: three or four unrelated words work well.

### Adding staff
Super Admins add people under **Settings → Security → Administrators** with the narrowest role that fits. The new
person gets a one-time link to choose their password. Changing a role, disabling an account or resetting two-factor
signs that person out everywhere. The last active Super Admin cannot be removed.

### Audit log and alerts
**Settings → Security → Audit log** (Super Admin) lists every sign-in, refusal and sensitive change with the time,
the person and a reference number. Entries can never be edited or deleted. Serious events (new Super Admin, two-factor
switched off or reset, recovery code used, repeated failed sign-ins) are also emailed to `SECURITY_ALERT_EMAIL` when
email is set up. An error message in the admin shows a "Reference" — quote it when asking for help.

### Images and uploads
Uploads accept JPEG, PNG, WebP and AVIF up to 4 MB and 40 megapixels, one file at a time. The file must really be the
image type its name says; files with hidden page or script code are refused, and camera details and GPS position are
removed from JPEG photos before they are stored. Supplier photos are only ever copied from the supplier sites
(cdn.shopify.com, powertronicecu.com, racedynamics.com).