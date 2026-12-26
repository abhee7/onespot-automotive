import "server-only";
import { mailClient } from "@/lib/account/client";
import { checkPassword } from "./passwords";
import { captureServerFailure } from "@/lib/monitoring/server";

/** What is needed to check an administrator's password. */
export type PasswordOwner = { email: string; passwordHash: string; authUserId: string | null };
export type PasswordResult = "ok" | "wrong" | "unavailable";

const isOutage = (e: { status?: number }) => !e.status || e.status >= 500 || e.status === 429;

/**
 * The first step of an admin sign-in: the password, at Supabase for accounts connected to it, else our own. An account
 * uses exactly one of the two: when Supabase does not answer there is no falling back to an older password. Supabase
 * only confirms the password. Roles, the second factor and the admin session stay ours, so a Supabase session (every
 * customer can have one) is worth nothing in the admin.
 */
export async function checkAdminPassword(password: string, user: PasswordOwner | null): Promise<PasswordResult> {
  if (!user?.authUserId) return (await checkPassword(password, user?.passwordHash)) ? "ok" : "wrong";
  // the dummy check keeps the answer from being quicker than the one for an unknown email
  const [result] = await Promise.all([atSupabase(user.email, user.authUserId, password), checkPassword(password, null)]);
  return result;
}

/** Checks the password and, with `next`, changes it. The Supabase session this opens is ended again at once. */
async function atSupabase(email: string, authUserId: string, password: string, next?: string): Promise<PasswordResult> {
  const client = mailClient();
  if (!client) return "unavailable";
  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) return isOutage(error) ? "unavailable" : "wrong";
    // the same address could belong to a different Supabase account by now: only the connected one counts
    const same = data.user.id === authUserId;
    let changed = true;
    if (same && next !== undefined) {
      const r = await client.auth.updateUser({ password: next });
      changed = !r.error || r.error.code === "same_password";
    }
    await client.auth.signOut({ scope: "local" });
    if (!same) return "wrong";
    return changed ? "ok" : "unavailable";
  } catch (e) {
    console.error("[admin] Supabase did not answer", e instanceof Error ? e.name : "unknown error");
    captureServerFailure("admin.supabase-sign-in", e);
    return "unavailable";
  }
}

export function changeSupabasePassword(user: { email: string; authUserId: string }, current: string, next: string): Promise<PasswordResult> {
  return atSupabase(user.email, user.authUserId, current, next);
}
