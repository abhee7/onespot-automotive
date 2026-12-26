import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { sessionClient } from "./client";
import { accountsEnabled, isAccountCookie } from "./config";
import { captureServerFailure } from "@/lib/monitoring/server";

export type Account = { customerId: string; name: string; email: string };

/**
 * The signed-in customer, or null. Asks Supabase every time (not just the cookie), so a session ended elsewhere stops
 * working at once. Orders are found through Customer.authUserId, which is only ever set after the person opened a link
 * sent to that email address: an email address inside a session is not proof of anything on its own.
 */
export const getAccount = cache(async (): Promise<Account | null> => {
  if (!accountsEnabled() || !(await cookies()).getAll().some((c) => isAccountCookie(c.name))) return null;
  const client = await sessionClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return null;
    const customer = await db.customer.findUnique({ where: { authUserId: data.user.id }, select: { id: true, name: true, email: true } });
    return customer ? { customerId: customer.id, name: customer.name, email: customer.email } : null;
  } catch (e) {
    console.error("[account] could not check a session", e instanceof Error ? e.name : "unknown error");
    captureServerFailure("account.session", e);
    return null;
  }
});

/** For pages that need a signed-in customer. */
export async function requireAccount(): Promise<Account> {
  if (!accountsEnabled()) notFound();
  return (await getAccount()) ?? redirect("/account/sign-in");
}
