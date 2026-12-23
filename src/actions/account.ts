"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { forgetSession, mailClient, sessionClient } from "@/lib/account/client";
import { audit, reportError } from "@/lib/audit";
import { db } from "@/lib/db";
import { clearLimit, clientIp, limitKey, overLimit } from "@/lib/rate-limit";
import { accountsEnabled } from "@/lib/account/config";
import { linkAccount } from "@/services/account";
import { adminPasswordSet } from "@/services/admin/supabase-admin";
import { accountNext, createAccountSchema, forgotSchema, setPasswordSchema, signInSchema } from "@/validations/account";
import type { ActionResult } from "@/types";

const MIN = 60 * 1000;
const OFF = "Customer accounts are not available right now.";
const TRY_LATER = "Something went wrong on our side. Please try again in a few minutes.";
const TOO_MANY = "Too many attempts. Please wait a while and try again.";
const WRONG = "The email or password is not correct. If you have not chosen a password yet, use “Forgot password”.";
const CHECK_FIELDS = "Please check the highlighted fields.";

type AuthFailure = { status?: number; code?: string; name?: string };
/** Supabase could not be reached or failed, as opposed to refusing what the customer typed. */
const isOutage = (e: AuthFailure) => !e.status || e.status >= 500;
/** Codes only: Supabase's own messages can repeat the email address. */
const failure = (e: AuthFailure) => Object.assign(new Error("Supabase refused or failed"), { name: "SupabaseAuth", code: `${e.code ?? e.name ?? "error"} (${e.status || "no answer"})` });

async function tooManyEmails(email: string): Promise<boolean> {
  const [byDevice, byEmail] = await Promise.all([overLimit("account-mail", await clientIp(), 6, 15 * MIN), overLimit("account-mail-to", email, 4, 60 * MIN)]);
  return byDevice || byEmail;
}

/**
 * Step 1 of a new account. No password yet: it is chosen from the emailed link, so nobody can prepare an account with
 * someone else's email address and wait for them to confirm it. The answer is the same whether the account exists or not.
 */
export async function createAccountAction(raw: unknown): Promise<ActionResult> {
  const parsed = createAccountSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: CHECK_FIELDS, fieldErrors: parsed.error.flatten().fieldErrors };
  const client = accountsEnabled() ? mailClient() : null;
  if (!client) return { ok: false, error: OFF };
  if (parsed.data.website) return { ok: true };
  const { email, name } = parsed.data;
  if (await tooManyEmails(email)) return { ok: false, error: TOO_MANY };
  const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true, data: { name } } });
  if (error) {
    await reportError("createAccountAction", failure(error));
    return { ok: false, error: "We couldn't send the email right now. Please try again in a few minutes." };
  }
  return { ok: true };
}

/** Always answers the same, and equally fast: what Supabase says would reveal who has an account. */
export async function forgotAccountPasswordAction(raw: unknown): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: CHECK_FIELDS, fieldErrors: parsed.error.flatten().fieldErrors };
  const client = accountsEnabled() ? mailClient() : null;
  if (!client) return { ok: false, error: OFF };
  if (parsed.data.website) return { ok: true };
  const { email } = parsed.data;
  if (await tooManyEmails(email)) return { ok: false, error: TOO_MANY };
  after(async () => {
    const { error } = await client.auth.resetPasswordForEmail(email);
    if (error) await reportError("forgotAccountPasswordAction", failure(error));
  });
  return { ok: true };
}

/**
 * Step 2, for new accounts and for forgotten passwords: the emailed link plus the chosen password. Signs a customer in.
 * An administrator is sent to the admin sign-in instead, where the second factor is asked.
 */
export async function setAccountPasswordAction(raw: unknown): Promise<ActionResult<{ next: "/account" | "/admin/login" }>> {
  const parsed = setPasswordSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: CHECK_FIELDS, fieldErrors: parsed.error.flatten().fieldErrors };
  if (await overLimit("account-link", await clientIp(), 10, 15 * MIN)) return { ok: false, error: TOO_MANY };
  const client = await sessionClient();
  if (!client) return { ok: false, error: OFF };
  const { type, token, password } = parsed.data;
  let stage: "link" | "password" | "connect" = "link";
  try {
    const { data, error } = await client.auth.verifyOtp({ type, token_hash: token });
    if (error && isOutage(error)) throw failure(error);
    if (error || !data.user?.email || !data.session) {
      return { ok: false, error: "This link has expired or was already used. Please ask for a new one." };
    }
    const user = data.user;

    stage = "password";
    const changed = await client.auth.updateUser({ password });
    // the password they already had is fine: they have just proved the mailbox is theirs
    if (changed.error && changed.error.code !== "same_password") {
      if (isOutage(changed.error)) throw failure(changed.error);
      await client.auth.signOut({ scope: "local" });
      await forgetSession();
      return { ok: false, error: "This password was not accepted. Please ask for a new link and choose a different one." };
    }
    // anyone else who was signed in to this account is out before it is connected to any orders
    const others = await client.auth.signOut({ scope: "others" });
    if (others.error) throw failure(others.error);

    stage = "connect";
    if (await adminPasswordSet({ authUserId: user.id, email: user.email! })) {
      await client.auth.signOut({ scope: "local" });
      await forgetSession();
      return { ok: true, data: { next: "/admin/login" } };
    }
    if (!accountsEnabled()) {
      await client.auth.signOut({ scope: "local" });
      await forgetSession();
      return { ok: false, error: OFF };
    }
    const { customerId, isNew } = await linkAccount(db, { authUserId: user.id, email: user.email!, name: user.user_metadata?.name });
    await clearLimit(limitKey("account-signin", user.email!.toLowerCase()));
    await audit({
      action: isNew ? "CUSTOMER_ACCOUNT_CREATE" : "CUSTOMER_PASSWORD_SET",
      entity: "Customer",
      entityId: customerId,
      summary: isNew ? "A customer confirmed their email address and opened an account" : "A customer set a new account password from an emailed link",
    });
    return { ok: true, data: { next: "/account" } };
  } catch (e) {
    await forgetSession();
    await reportError("setAccountPasswordAction", e);
    return { ok: false, error: stage === "link" ? TRY_LATER : "Something went wrong on our side. Please ask for a new link and try again." };
  }
}

export async function signInAction(raw: unknown, next: unknown): Promise<ActionResult<{ next: string }>> {
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: CHECK_FIELDS, fieldErrors: parsed.error.flatten().fieldErrors };
  const { email, password } = parsed.data;
  const [byDevice, byEmail] = await Promise.all([overLimit("account-signin-ip", await clientIp(), 20, 15 * MIN), overLimit("account-signin", email, 10, 15 * MIN)]);
  if (byDevice || byEmail) return { ok: false, error: `${TOO_MANY} You can also use “Forgot password”.` };
  const client = accountsEnabled() ? await sessionClient() : null;
  if (!client) return { ok: false, error: OFF };
  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      if (isOutage(error)) throw failure(error);
      if (error.status === 429) return { ok: false, error: TOO_MANY };
      return { ok: false, error: WRONG };
    }
    const customer = await db.customer.findUnique({ where: { authUserId: data.user.id }, select: { id: true } });
    if (!customer) {
      // the password is right, but this person never opened a link we sent: no proof that the mailbox is theirs
      await client.auth.signOut({ scope: "local" });
      await forgetSession();
      return { ok: false, error: WRONG };
    }
    await clearLimit(limitKey("account-signin", email));
    return { ok: true, data: { next: accountNext(next) } };
  } catch (e) {
    await forgetSession();
    await reportError("signInAction", e);
    return { ok: false, error: TRY_LATER };
  }
}

async function signOut(scope: "local" | "global"): Promise<never> {
  const client = await sessionClient();
  try {
    const result = await client?.auth.signOut({ scope });
    if (result?.error) await reportError("signOutAction", failure(result.error));
  } catch (e) {
    await reportError("signOutAction", e);
  }
  await forgetSession();
  redirect("/account/sign-in");
}

export async function signOutAction(): Promise<void> {
  await signOut("local");
}

export async function signOutEverywhereAction(): Promise<void> {
  await signOut("global");
}
