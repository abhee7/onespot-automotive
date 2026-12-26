import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { ACCOUNT_COOKIE, accountCookieOptions, isAccountCookie, supabaseConfig, supabaseFetch } from "./config";
import { captureServerFailure } from "@/lib/monitoring/server";

/** The only pages that read the customer's session, so the only ones that keep it fresh. */
export function usesAccount(path: string): boolean {
  return path === "/account" || path.startsWith("/account/") || path === "/checkout";
}

/**
 * Pages cannot write cookies, so an expired session is renewed here, before the page runs. This decides nothing about
 * access: it only swaps tokens. Who the visitor is, is checked with Supabase in lib/account/session.
 * Returns what to add to the response, or null when there is nothing to add.
 */
export async function refreshAccountSession(request: NextRequest): Promise<((response: NextResponse) => void) | null> {
  const config = supabaseConfig();
  if (!config || !request.cookies.getAll().some((c) => isAccountCookie(c.name))) return null;
  const changes: ((response: NextResponse) => void)[] = [];
  const client = createServerClient(config.url, config.key, {
    cookieOptions: { name: ACCOUNT_COOKIE },
    global: { fetch: supabaseFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies) {
        for (const { name, value, options } of cookies) {
          request.cookies.set(name, value); // so the page behind the proxy already sees the new one
          changes.push((response) => response.cookies.set(name, value, accountCookieOptions(options)));
        }
      },
    },
  });
  try {
    // the library retries for up to half a minute when Supabase does not answer; a page cannot wait that long
    await Promise.race([client.auth.getSession(), new Promise((resolve) => setTimeout(resolve, 5000))]);
  } catch (e) {
    console.error("[account] could not renew a session", e instanceof Error ? e.name : "unknown error");
    captureServerFailure("account.refresh", e);
  }
  return changes.length ? (response) => changes.forEach((change) => change(response)) : null;
}
