# Sign-in with Supabase

Customers can open an account, see their orders and check out faster. Ordering without an account still works.
Supabase holds only email addresses, scrambled passwords and sessions. Orders and customer records stay in our own database.

**Accounts for customers are off until all three settings below exist.** Without them the account pages answer "not found" and nothing links to them.
Administrators need only the first two.

## Setting it up (owner)

Never send a key in a chat or an email, and never commit one.

1. Create a project at supabase.com. Choose London (`eu-west-2`), next to the servers: only they talk to Supabase, never the customer's browser. See `SUPABASE_SETUP.md` for the whole project. Use a second project for previews and local work, so tests never touch real accounts.
2. **Project Settings → API Keys**: copy the project URL and the **publishable** key. Do not use the secret key: the shop refuses it.
3. In Vercel (Production; the second project's values in Preview) add, then redeploy:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `CUSTOMER_ACCOUNTS` = `on` (only after step 6)
4. **Authentication → Providers → Email**: keep "Confirm email" **on**, minimum password length 12, no required character types.
   Turn off every sign-in method that is not used.
5. **Authentication → URL Configuration**: Site URL = the shop's address, without a slash at the end.
6. **Authentication → SMTP Settings**: add an email service (for example Resend, with our own domain).
   Supabase's built-in sender only reaches members of the Supabase team and sends about 2 emails an hour, so customers get nothing without this.
7. **Authentication → Email Templates**: in each template, replace the link with the one shown. Supabase only allows this after step 6, and without it its links do not work here. Everything after the `#` stays out of server logs.

   | Template | Link |
   | --- | --- |
   | Confirm signup | `{{ .SiteURL }}/account/set-password#email.{{ .TokenHash }}` |
   | Magic link | `{{ .SiteURL }}/account/set-password#email.{{ .TokenHash }}` |
   | Reset password | `{{ .SiteURL }}/account/set-password#recovery.{{ .TokenHash }}` |

8. **Authentication → Rate Limits**: Supabase counts by internet address, and all our customers reach it from our server. Raise the limits for sign-in, token refresh and verification to fit the expected number of customers. The shop has its own limits per visitor and per email address.
9. Test on a preview first: create an account, use the link, sign out, sign in, reset the password.

## How it stays safe

- The password is chosen **from the emailed link**, never before it. Nobody can prepare an account with someone else's address.
- `Customer.authUserId` connects an account to its orders. It is set only after a one-time link was accepted. A Supabase session on its own shows nothing.
- Every order query filters on the signed-in customer's id. Another person's order number is "not found".
- Each account page asks Supabase whether the session is still valid, so signing out works at once on every device.
- The session cookie cannot be read by scripts. The browser never talks to Supabase, so the content security policy is unchanged.
- Checkout suggests an address only from an order placed while signed in. Anyone can type any email address into a guest order.
- Sign-in, reset and create answer the same way for known and unknown addresses.

Our side is tested against a small stand-in for Supabase (`tests/support/fake-supabase.ts`). That does not replace step 9.

To switch accounts off again, remove `CUSTOMER_ACCOUNTS` and redeploy. Orders and guest checkout are not affected.

## Administrators

An administrator can sign in with a Supabase password. Everything after the password stays in the shop: roles, the
authenticator app (two-factor), the 30-minute rules, signing out other devices and the activity log.

Create one, or move an existing administrator over (without `--apply` it only says what it would do; a live database also needs `--allow-remote`):

```
npx tsx --conditions=react-server scripts/admin-account.ts create --email you@example.com --apply
```

1. Supabase emails a link. It connects the account only within 24 hours.
2. Choose a password. The page then goes to the admin sign-in.
3. Sign in and set up the authenticator app. Nothing else in the admin opens before that. Keep the recovery codes.

- A customer account never becomes an administrator, even with the same email address. Only the command above invites one.
- An account uses either Supabase or the shop's own password, never both. Other administrators keep their present password.
- **If Supabase is down**, connected administrators cannot sign in. Way back in: `scripts/admin-account.ts reset-link`. It sets a shop password again and disconnects Supabase for that account. The authenticator is still asked.
- Administrators need steps 1 to 5 and 7 above. Supabase's built-in email sender is enough for addresses in the Supabase team.
