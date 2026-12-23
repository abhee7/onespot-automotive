// Customer accounts: Supabase looks after the email addresses, passwords and sessions. Orders and customer records stay in
// our own database. Everything runs on our server, so the browser never talks to Supabase and never sees a key or token.
// Used by the proxy too: keep this file free of database and `server-only` imports.

/** Our own cookie name. Long sessions are split by the library into `${ACCOUNT_COOKIE}.0`, `.1` and so on. */
export const ACCOUNT_COOKIE = "osa-account";
const COOKIE_DAYS = 30;

export type SupabaseConfig = { url: string; key: string };

let warned = false;
function refuse(reason: string): null {
  if (!warned) console.error(`[account] Customer accounts are off: ${reason}`);
  warned = true;
  return null;
}

/** A secret key would work here too, but it can read and change every account, so it is refused. */
function isSecretKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    return (JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { role?: string }).role !== "anon";
  } catch {
    return false;
  }
}

/** Null until both values are set. */
export function supabaseConfig(): SupabaseConfig | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return refuse("SUPABASE_URL is not a web address.");
  }
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !local) return refuse("SUPABASE_URL must start with https://.");
  if (isSecretKey(key)) return refuse("SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key.");
  return { url, key };
}

/**
 * Accounts for customers need a second, separate switch: administrators can use Supabase before an email service for
 * customers is set up. While off, the customer pages answer "not found" and nothing links to them.
 */
export const accountsEnabled = () => supabaseConfig() !== null && process.env.CUSTOMER_ACCOUNTS?.trim().toLowerCase() === "on";

export function isAccountCookie(name: string): boolean {
  return name === ACCOUNT_COOKIE || name.startsWith(`${ACCOUNT_COOKIE}.`) || name.startsWith(`${ACCOUNT_COOKIE}-`);
}

/** What the library asks for, made stricter: scripts can never read the cookie, and it ends 30 days after the last use. */
export function accountCookieOptions<T extends { maxAge?: number }>(options: T) {
  return {
    ...options,
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: options.maxAge === 0 ? 0 : COOKIE_DAYS * 24 * 60 * 60,
  };
}

/** A Supabase outage must not hang our pages. */
export const supabaseFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(8000) });
