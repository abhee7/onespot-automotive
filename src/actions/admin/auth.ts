"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { checkAdminPassword } from "@/lib/auth/admin-password";
import { getAuthState, requireUser } from "@/lib/auth/guards";
import { isAdminRole, mfaRequired } from "@/lib/auth/permissions";
import { safeNext } from "@/lib/auth/safe-next";
import { endSession, markReauthenticated, startSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { emailConfigured, sendEmail } from "@/lib/email";
import { clearLimit, clientIp, hitLimit, limitKey } from "@/lib/rate-limit";
import { requestMeta } from "@/lib/request-meta";
import { absoluteUrl } from "@/lib/site";
import { INVITE_MS, sendAdminLink } from "@/services/admin/supabase-admin";
import { changePassword, confirmMfaSetup, consumeSecondFactor, createResetToken, resetPasswordWithToken } from "@/services/admin/security";
import {
  confirmIdentitySchema,
  loginSchema,
  mfaCodeSchema,
  passwordChangeSchema,
  resetPasswordSchema,
  resetRequestSchema,
  type LoginInput,
  type PasswordChangeInput,
  type ResetPasswordInput,
} from "@/validations/security";
import { fail, zodFail, type AdminResult } from "./result";

const MIN = 60_000;
const GENERIC_ERROR = "Invalid email or password.";
const SIGN_IN_DOWN = "The sign-in service did not answer. Please try again in a few minutes.";
const ACCOUNT_HARD_CAP = 60;
const tooMany = (sec: number) => fail(`Too many attempts. Try again in about ${Math.max(1, Math.ceil(sec / 60))} minute(s).`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Limits are counted before the password is checked, so a burst of parallel guesses cannot slip through.
 * Per person and address: short lock, then a longer one. Per address: stops one machine trying many accounts.
 * Per account from everywhere: slows down after 20 an hour and refuses after 60, so guesses spread over many machines stay
 * capped. The hard cap is set high, so blocking the owner on purpose takes a sustained attack, and it ends after the hour.
 */
export async function loginAction(input: LoginInput): Promise<AdminResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail(GENERIC_ERROR);
  const email = parsed.data.email.toLowerCase();
  const ip = await clientIp();
  const keys = { pair: limitKey("login", email, ip), pairLong: limitKey("login-long", email, ip), account: limitKey("login-account", email) };

  const perIp = await hitLimit(limitKey("login-ip", ip), 40, 15 * MIN);
  const pairLong = await hitLimit(keys.pairLong, 15, 60 * MIN);
  const pair = await hitLimit(keys.pair, 5, 10 * MIN);
  const account = await hitLimit(keys.account, 20, 60 * MIN);
  const blocked = [perIp, pairLong, pair].filter((l) => l.limited);
  if (blocked.length) {
    if (perIp.count === 41 || pair.count === 6 || pairLong.count === 16) {
      await audit({ action: "LOGIN_LIMIT", result: "DENIED", severity: "ALERT", summary: "Too many failed sign-ins; attempts are paused for a while" });
    }
    return tooMany(Math.max(...blocked.map((l) => l.retryAfterSec)));
  }
  if (account.limited) {
    if (account.count === 21) await audit({ action: "LOGIN_ATTACK", result: "DENIED", severity: "ALERT", summary: "One account is being guessed from many addresses; sign-in for it is slowed down" });
    if (account.count > ACCOUNT_HARD_CAP) {
      if (account.count === ACCOUNT_HARD_CAP + 1) await audit({ action: "LOGIN_ATTACK", result: "DENIED", severity: "ALERT", summary: "One account had too many sign-in attempts; sign-in for it is paused for up to an hour" });
      return tooMany(account.retryAfterSec);
    }
    await wait(Math.min(4000, 250 * (account.count - 20)));
  }

  const user = await db.user.findUnique({ where: { email }, select: { id: true, email: true, role: true, isActive: true, passwordHash: true, authUserId: true, mfaEnabledAt: true } });
  const checked = await checkAdminPassword(parsed.data.password, user);
  if (checked === "unavailable") {
    await audit({ action: "LOGIN", result: "FAILURE", severity: "WARNING", entity: "User", entityId: user?.id, summary: "Sign-in not possible: Supabase did not answer" });
    return fail(SIGN_IN_DOWN);
  }
  const valid = checked === "ok";
  if (!user || !valid || !user.isActive || !isAdminRole(user.role)) {
    const why = !user ? "unknown account" : !valid ? "wrong password" : "account not allowed";
    await audit({ action: "LOGIN", result: "FAILURE", severity: "WARNING", entity: "User", entityId: user?.id, summary: `Sign-in refused: ${why}` });
    return fail(GENERIC_ERROR);
  }

  await Promise.all([clearLimit(keys.pair), clearLimit(keys.pairLong), clearLimit(keys.account)]);
  const next = safeNext(parsed.data.next);
  if (user.mfaEnabledAt) {
    await startSession(user.id, { full: false, mfa: false });
    redirect(`/admin/verify?next=${encodeURIComponent(next)}`);
  }
  await finishLogin(user, { full: !mfaRequired(user.role), mfa: false });
  redirect(mfaRequired(user.role) ? "/admin/mfa-setup" : next);
}

/** Records a completed sign-in. A browser this person never used before is worth a warning. */
async function finishLogin(user: { id: string; role: string }, opts: { full: boolean; mfa: boolean }) {
  const { userAgent } = await requestMeta();
  const [known, any] = await Promise.all([
    db.adminSession.findFirst({ where: { userId: user.id, userAgent, reauthAt: { not: null } }, select: { id: true } }),
    db.adminSession.findFirst({ where: { userId: user.id, reauthAt: { not: null } }, select: { id: true } }),
  ]);
  await startSession(user.id, opts);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() }, select: { id: true } });
  const fresh = !!any && !known;
  await audit({
    action: fresh ? "LOGIN_NEW_DEVICE" : "LOGIN",
    actor: user,
    severity: fresh ? "WARNING" : "INFO",
    entity: "User",
    entityId: user.id,
    summary: opts.full
      ? `${fresh ? "Signed in from a new browser" : "Signed in"}${opts.mfa ? " with the second factor" : ""}`
      : "Password accepted; two-factor set-up is still required before anything else",
  });
}

/** Counted per person, not per address: a six-digit code must not be guessable from many machines. */
async function checkSecondFactor(user: { id: string; role: string }, code: string): Promise<AdminResult> {
  const key = limitKey("mfa", user.id);
  const limit = await hitLimit(key, 6, 15 * MIN);
  if (limit.limited) {
    if (limit.count === 7) await audit({ action: "MFA_LIMIT", actor: user, result: "DENIED", severity: "ALERT", summary: "Too many wrong codes after a correct password" });
    return tooMany(limit.retryAfterSec);
  }
  const how = await consumeSecondFactor(user.id, code);
  if (!how) {
    await audit({ action: "MFA_VERIFY", actor: user, result: "FAILURE", severity: "WARNING", entity: "User", entityId: user.id, summary: "Wrong authenticator or recovery code" });
    return fail("That code is not right or was already used. Enter the newest code from your app.");
  }
  await clearLimit(key);
  if (how === "recovery") await audit({ action: "MFA_RECOVERY_USED", actor: user, severity: "ALERT", entity: "User", entityId: user.id, summary: "A recovery code was used instead of the authenticator" });
  return { ok: true };
}

export async function verifyMfaAction(input: { code: string; next?: string }): Promise<AdminResult> {
  const state = await getAuthState();
  if (!state) redirect("/admin/login");
  if (state.stage === "enrol") redirect("/admin/mfa-setup");
  if (state.stage === "verify") {
    const code = mfaCodeSchema.safeParse(input?.code);
    if (!code.success) return zodFail(code.error);
    const r = await checkSecondFactor(state.user, code.data);
    if (!r.ok) return r;
    await finishLogin(state.user, { full: true, mfa: true });
  }
  redirect(safeNext(input?.next));
}

/** First-time set-up, also from Settings. The browser gets a new session once the second factor is on. */
export async function enableMfaAction(rawCode: string): Promise<AdminResult<{ codes: string[] }>> {
  const state = await getAuthState();
  if (!state) redirect("/admin/login");
  if (state.session.user.mfaEnabledAt) return fail("Two-factor sign-in is already on.");
  const code = mfaCodeSchema.safeParse(rawCode);
  if (!code.success) return zodFail(code.error);
  const limit = await hitLimit(limitKey("mfa-setup", state.user.id), 10, 15 * MIN);
  if (limit.limited) return tooMany(limit.retryAfterSec);
  const r = await confirmMfaSetup(state.user, code.data);
  if (!r.ok) return fail(r.error);
  await startSession(state.user.id, { full: true, mfa: true });
  return { ok: true, data: { codes: r.codes } };
}

/** High-risk actions ask for this when the last proof is too old: the authenticator if there is one, else the password. */
export async function confirmIdentityAction(value: string): Promise<AdminResult> {
  const me = await requireUser();
  const parsed = confirmIdentitySchema.safeParse(value);
  if (!parsed.success) return zodFail(parsed.error);
  const user = await db.user.findUnique({ where: { id: me.id }, select: { email: true, passwordHash: true, authUserId: true, mfaEnabledAt: true } });
  if (user?.mfaEnabledAt) {
    const r = await checkSecondFactor(me, parsed.data);
    if (!r.ok) return r;
  } else {
    const limit = await hitLimit(limitKey("reauth", me.id), 6, 15 * MIN);
    if (limit.limited) return tooMany(limit.retryAfterSec);
    const checked = await checkAdminPassword(parsed.data, user);
    if (checked === "unavailable") return fail(SIGN_IN_DOWN);
    if (checked !== "ok") {
      await audit({ action: "REAUTH", actor: me, result: "FAILURE", severity: "WARNING", summary: "Wrong password when confirming a sensitive action" });
      return fail("Wrong password.");
    }
  }
  await markReauthenticated(me.sessionId);
  await audit({ action: "REAUTH", actor: me, summary: "Identity confirmed for a sensitive action" });
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  const state = await getAuthState();
  await endSession();
  if (state) await audit({ action: "LOGOUT", actor: state.user, summary: "Signed out" });
  redirect("/admin/login");
}

export async function changePasswordAction(input: PasswordChangeInput): Promise<AdminResult> {
  const me = await requireUser();
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const key = limitKey("password-change", me.id);
  const limit = await hitLimit(key, 6, 15 * MIN);
  if (limit.limited) return tooMany(limit.retryAfterSec);
  const r = await changePassword(me, me.sessionId, parsed.data.currentPassword, parsed.data.newPassword);
  if (!r.ok) return fail(r.error, { [r.error.startsWith("Current") ? "currentPassword" : "newPassword"]: [r.error] });
  await clearLimit(key);
  return { ok: true };
}

/** Always the same answer, and the work happens after it, so nobody can find out which emails have an account. */
export async function requestPasswordResetAction(input: { email: string }): Promise<AdminResult> {
  const parsed = resetRequestSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { email } = parsed.data;
  const ip = await clientIp();
  const byIp = await hitLimit(limitKey("reset-ip", ip), 10, 60 * MIN);
  if (byIp.limited) return tooMany(byIp.retryAfterSec);
  const byEmail = await hitLimit(limitKey("reset-email", email), 3, 60 * MIN);
  if (byEmail.limited) return { ok: true };
  after(async () => {
    const user = await db.user.findUnique({ where: { email }, select: { id: true, email: true, role: true, isActive: true, authUserId: true, authInvitedAt: true } });
    if (!user?.isActive || !isAdminRole(user.role)) return;
    // an invitation that ran out can no longer connect the account, so its link would lead nowhere
    if (user.authUserId || (user.authInvitedAt && Date.now() - user.authInvitedAt.getTime() < INVITE_MS)) {
      const sent = await sendAdminLink(user);
      await audit({ action: "PASSWORD_LINK", actor: user, result: sent ? "SUCCESS" : "FAILURE", entity: "User", entityId: user.id, summary: "Supabase password link requested from the sign-in page" });
      return;
    }
    if (!emailConfigured()) return;
    const token = await createResetToken(user.id);
    const sent = await sendEmail(
      email,
      "Set a new Onespot admin password",
      `Use this link within 30 minutes to set a new password:\n\n${absoluteUrl("/admin/reset")}#${token}\n\nIf you did not ask for this, ignore this email. Your password has not changed.`,
    );
    await audit({ action: "PASSWORD_LINK", actor: user, result: sent ? "SUCCESS" : "FAILURE", entity: "User", entityId: user.id, summary: "Password reset link requested from the sign-in page" });
  });
  return { ok: true };
}

export async function resetPasswordAction(input: ResetPasswordInput): Promise<AdminResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const limit = await hitLimit(limitKey("reset-use", await clientIp()), 10, 15 * MIN);
  if (limit.limited) return tooMany(limit.retryAfterSec);
  const r = await resetPasswordWithToken(parsed.data.token, parsed.data.newPassword);
  return r.ok ? { ok: true } : fail(r.error);
}
