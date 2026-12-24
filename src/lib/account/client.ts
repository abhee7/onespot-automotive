import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { ACCOUNT_COOKIE, accountCookieOptions, isAccountCookie, supabaseConfig, supabaseFetch } from "./config";

/** The signed-in customer's client for this request. Never keep it in a variable shared between requests. */
export async function sessionClient() {
  const config = supabaseConfig();
  if (!config) return null;
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: { name: ACCOUNT_COOKIE },
    global: { fetch: supabaseFetch },
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, accountCookieOptions(options));
        } catch {
          // a page is rendering: only actions may write cookies, and the proxy has already renewed the session
        }
      },
    },
  });
}

/** For asking Supabase to send an email. It belongs to nobody and leaves nothing in the browser. */
export function mailClient() {
  const config = supabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: supabaseFetch },
  });
}

/** Signs this browser out even when Supabase cannot be reached. Actions only. */
export async function forgetSession(): Promise<void> {
  const store = await cookies();
  for (const { name } of store.getAll()) if (isAccountCookie(name)) store.delete(name);
}
