# Error monitoring with Sentry

Sentry tells you when something breaks for a visitor or an administrator: what failed, on which page, and in which line of
our code. It is optional. Without `NEXT_PUBLIC_SENTRY_DSN` the website works the same and reports nothing.

| File | What it does |
|---|---|
| `src/instrumentation-client.ts` | starts Sentry in the browser |
| `src/instrumentation.ts`, `sentry.server.config.ts` | start Sentry on the server and report every error nobody caught |
| `src/lib/monitoring/options.ts` | settings shared by both: sample rates, and everything the SDK may not collect |
| `src/lib/monitoring/sanitize.ts` | the privacy filter: the last step before anything leaves |
| `src/lib/monitoring/capture.ts`, `server.ts` | report a failure that our code handled itself |
| `src/lib/audit.ts` | `reportError` and `reportUnexpected`, which server actions and routes use |
| `next.config.ts` | source maps, only while building |
| `src/proxy.ts` | allows the browser to send to this one Sentry address |

There is no `sentry.edge.config.ts`: nothing in this project runs on the Edge runtime.

## 1. Sentry account

1. Sign up at <https://sentry.io/signup/>, or sign in. Choose the data region yourself: it cannot be changed later.
2. Note the **organisation slug**: the part before `.sentry.io` in the address of your dashboard. For this project: `seenworks`.
3. **Settings → Security & Privacy** (of the organisation): switch on **Prevent Storing of IP Addresses**, keep **Data Scrubber** and
   **Use Default Scrubbers** on. The website already leaves this data out; this is a second lock on Sentry's side.
4. Turn on two-factor sign-in for every member.

## 2. The Next.js project

Already made on 26 December 2026: `onespot-automotive` in the organisation `seenworks`. To make another one:
**Projects → Create Project → Next.js**. Skip the wizard and the code it shows; the code is already here.

The address errors are sent to is under **Project Settings → Client Keys (DSN)**.

## 3. Settings

| Name | Where | Secret? | Meaning |
|---|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | local, Preview, Production | no | where errors go. It can send errors but not read them, and it is visible in the browser by design |
| `SENTRY_ORG` | Preview, Production | no | organisation slug, `seenworks` |
| `SENTRY_PROJECT` | Preview, Production | no | project slug, `onespot-automotive` |
| `SENTRY_AUTH_TOKEN` | Preview, Production | **yes** | uploads source maps while building. Never give it a `NEXT_PUBLIC_` name |
| `SENTRY_TEST_PAGE` | Preview, for a test only | no | `true` opens `/monitoring-test`. Ignored on the live site |

There is no separate `SENTRY_DSN`: the server uses the same address as the browser.
All of them are read **while building**. After a change, deploy again.

## 4. On your computer

1. Put the DSN in `.env` (git ignores it): `NEXT_PUBLIC_SENTRY_DSN="https://…"`
2. Restart `npm run dev`.

Errors appear with the environment `development`. To stop sending from your computer, empty the value and restart.
A production build on your computer is also marked `development`, so it never mixes with the live site.

## 5. Vercel Preview

1. Vercel → project → **Settings → Environment Variables**.
2. Add `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` (section 7), tick **Preview** only, and mark the token **Sensitive**.
3. For a test, also add `SENTRY_TEST_PAGE` = `true`, Preview only.
4. Redeploy the preview and follow section 8. Remove `SENTRY_TEST_PAGE` afterwards and redeploy.

## 6. Vercel Production

Do this after the preview test passed, with the owner's approval, like every production change.

1. Add the same four settings with **Production** ticked. Do not add `SENTRY_TEST_PAGE`.
2. Deploy. Nothing else is needed: no database change, no change to the shop.
3. In Sentry, **Alerts → Create Alert**: "a new issue is created", environment `production`, email to you.
4. Update the privacy page before launch: Sentry is a company that receives technical error data for you.

The live site records 1 in 10 page loads for performance, and every error. Preview and development record every page load.

## 7. Readable stack traces (source maps)

The browser gets compressed code. Source maps let Sentry translate an error back to our TypeScript.

1. Sentry → **Settings → Organization Tokens → Create New Token**. The name can be `vercel-builds`. Copy it once.
2. Put it in Vercel as `SENTRY_AUTH_TOKEN`, marked **Sensitive**. Do not send it by chat or email and do not commit it.
3. Deploy. The build uploads the maps for that release and deletes them, so visitors can never download them.

What happens otherwise:

- **No token**: no public source maps are made at all. Errors still arrive, but browser errors show compressed code.
- **Wrong token, or Sentry is down**: the build prints `[sentry] source maps were not uploaded` and carries on. The maps are deleted anyway.

An error that arrived before the maps of its build were uploaded can stay compressed. Errors from the next deployment are readable.

To check a deployment: open any `/_next/static/chunks/….js` file of the site and add `.map` to its address. It must answer "404".

## 8. Test

`/monitoring-test` has one button per kind of error. It opens with `npm run dev`, and on a preview with `SENTRY_TEST_PAGE=true`.
On the live site the page, its route and its server action always answer "404", whatever the settings say.

1. Open `/monitoring-test`, type a word of letters as label (for example your name and the weekday), press each button.
2. In Sentry, open **Issues** and search for `Sentry test error`. They arrive within a minute.
3. Check:

| Button | Expected in Sentry |
|---|---|
| Browser: button click, unhandled promise, error screen | the message; the last one also shows the normal "Engine stalled" page to the visitor |
| Server: route handler, server action, page | the message and the file it happened in |
| Server: handled failure | tag `where` = `monitoring-test.handled`, tag `reference` = the reference in the answer |
| Server: database error | only `Database request failed (…)`, never the text of the query's values |
| Server: made-up private data | `[email]`, `[number]`, `[token]`, `[hidden]`, `[connection string]` instead of the values |

4. Open one issue: the stack trace must show TypeScript files and lines.
5. Select the test issues and press **Resolve**.

The automatic tests are in `tests/monitoring.test.ts` (`npx vitest run tests/monitoring.test.ts`).

## 9. Looking into an error

1. Open the issue. Read the message, then the first **in app** line of the stack trace: that is our own code.
2. Tags to look at: `environment` (live or preview), `where` (the operation, such as `placeOrderAction`), `release` (the commit).
3. A visitor or administrator quotes a **reference**, as in "Something went wrong. (Reference 1a2b3c4d5e6f)": search in Sentry for
   `reference:1a2b3c4d5e6f`. The same reference is in the Vercel log and, for admin actions, in the audit log.
4. **Breadcrumbs** show the steps before the error; **Trace** shows which part of a page was slow.
5. A database error shows only its code. `P1001`/`P1002`: the database did not answer. `P2024`: too many connections. `P2028`: a transaction took too long.
6. After the fix is live, press **Resolve in the next release**. If it comes back, Sentry reopens it.

An error screen that says `Ref: …` shows a digest from Next.js. Look for the server error of the same minute instead.

## 10. Privacy

**Never switched on:** Session Replay, profiling, log collection. Do not add Session Replay before somebody has decided what must be
masked: it records what visitors see and type.

**Not collected at all** (`NOTHING_PERSONAL` in `options.ts`): user details and IP address, cookies, request and response headers and
contents, form contents, search parameters, database values, values of variables in the code.

**Removed from what is left** (`sanitize.ts`): email addresses, phone, card and other long numbers, IP addresses, passwords and
tokens (including those of Supabase, Shopify, Razorpay, Cloudinary, GitHub and Sentry), connection strings, database hosts, everything after `?`
or `#` in an address, order numbers in account addresses, log lines, attributes of clicked elements, and the whole message of a database
error. If the filter itself fails, nothing is sent.

**What the filter cannot do:** recognise a person's name or a street address inside a sentence. So never write
`throw new Error("No stock for " + customer.name)`; use an id. This holds for every new integration as well.

**What Sentry does receive:** the error message, our own source lines, page address without parameters, browser and system
version, the operation's name, the reference, and timings. Record ids in addresses such as `/admin/orders/<id>` stay readable.

**When a new integration is added** (Shopify, Razorpay, more Supabase): in the `catch`, call
`await reportError("shopify.checkout", e)`, or `captureServerFailure("razorpay.webhook", e)` where nobody sees a message. Do not report a
refused payment or a wrong password: those are normal. Never pass the request or its contents. A new kind of key goes into `RULES` in
`sanitize.ts`, with a line in the tests.

## 11. Switching Sentry off

Fastest first. None of these touches orders, products or sign-in.

1. **Stop receiving, at once:** Sentry → Project Settings → Client Keys (DSN) → **Disable**. The website keeps trying and is refused; visitors notice nothing.
2. **Stop sending:** remove `NEXT_PUBLIC_SENTRY_DSN` in Vercel and redeploy. Sentry never starts, and its address leaves the content
   security policy. Its code stays in the browser files, unused; only step 3 takes that out.
3. **Remove it completely:** undo the commits that added it and run `npm install`.

If a token has leaked: Sentry → Settings → Organization Tokens → delete it, make a new one, replace it in Vercel.
