# Customer accounts with Supabase

Customers can open an account, see their orders and check out faster. Ordering without an account still works.
Supabase holds only email addresses, scrambled passwords and sessions. Orders and customer records stay in our own database.

**Accounts are off until both settings below exist.** Without them the account pages answer "not found" and nothing links to them.

## Setting it up (owner)

Never send a key in a chat or an email, and never commit one.

1. Create a project at supabase.com. Choose the region nearest to the customers (Mumbai). Use a second project for previews and local work, so tests never touch real accounts.
2. **Project Settings → API Keys**: copy the project URL and the **publishable** key. Do not use the secret key: the shop refuses it.
3. In Vercel (Production; the second project's values in Preview) add, then redeploy:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
4. **Authentication → Providers → Email**: keep "Confirm email" **on**, minimum password length 12, no required character types.
   Turn off every sign-in method that is not used.
5. **Authentication → URL Configuration**: Site URL = the shop's address, without a slash at the end.
6. **Authentication → SMTP Settings**: add an email service (for example Resend, with our own domain).
   Supabase's built-in sender only reaches members of the Supabase team and sends about 2 emails an hour, so customers get nothing without this.
7. **Authentication → Email Templates**: in each template, replace the link with the one shown. Everything after the `#` stays out of server logs.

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

To switch accounts off again, remove the two settings and redeploy. Orders and guest checkout are not affected.

## Next step: the admin sign-in (not built)

The admin keeps its present sign-in for now. The plan, as its own reviewed change:

1. **Supabase replaces the password check and the reset email only.** `User`, roles, permissions, `AdminSession` (30-minute rules, sign-out of others, re-confirmation) and the audit log stay as they are. This keeps one permission system.
2. **Use a separate Supabase project for staff**, with sign-ups turned off. A customer account can then never become an admin account.
3. Add `User.authUserId`. It is filled in once per person by a Super Admin or by `scripts/admin-account.ts`, never by matching an email address at sign-in.
4. **Two-factor:** keep our own authenticator check at first. It already covers recovery codes and one-time use of each code.
5. **No lock-out:** both sign-ins work side by side behind a setting until each admin has signed in through Supabase. `scripts/admin-account.ts` stays as the way back in.
6. Remove the old password columns only in a later release.

Needed first: a real email address for each admin. The present ones end in `.demo` and cannot receive email.
