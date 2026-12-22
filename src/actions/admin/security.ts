"use server";

import { revalidatePath } from "next/cache";
import { audit, reportError } from "@/lib/audit";
import { recentlyAuthenticated, requirePermission, requireUser, type AdminUser } from "@/lib/auth/guards";
import { mfaRequired } from "@/lib/auth/permissions";
import { revokeUserSessions } from "@/lib/auth/session";
import { hitLimit, limitKey } from "@/lib/rate-limit";
import {
  changeAdminRole,
  createAdminResetLink,
  createAdminUser,
  disableMfa,
  regenerateRecoveryCodes,
  resetAdminMfa,
  revokeOwnSession,
  setAdminActive,
  signOutAdmin,
  type Outcome,
} from "@/services/admin/security";
import { changeRoleSchema, newAdminUserSchema, userActiveSchema, type NewAdminUserInput } from "@/validations/security";
import { fail, invalidId, isUniqueError, needsReauth, validId, zodFail, type AdminResult } from "./result";

const PAGE = "/admin/settings/security";

// ───────── your own account
export async function revokeSessionAction(sessionId: string): Promise<AdminResult> {
  const me = await requireUser();
  if (!validId(sessionId)) return invalidId();
  const done = await revokeOwnSession(me, sessionId);
  revalidatePath(PAGE);
  return done ? { ok: true } : fail("This device is already signed out.");
}

/** Every other device; the one in use stays signed in. */
export async function revokeOtherSessionsAction(): Promise<AdminResult<{ count: number }>> {
  const me = await requireUser();
  const count = await revokeUserSessions(me.id, "REVOKED_BY_USER", { except: me.sessionId });
  await audit({ action: "SESSIONS_REVOKED", actor: me, entity: "User", entityId: me.id, severity: "WARNING", summary: `Signed out ${count} other device(s)` });
  revalidatePath(PAGE);
  return { ok: true, data: { count } };
}

export async function disableMfaAction(): Promise<AdminResult> {
  const me = await requireUser();
  if (mfaRequired(me.role)) return fail("Your role must use two-factor sign-in, so it cannot be switched off.");
  if (!(await recentlyAuthenticated())) return needsReauth();
  await disableMfa(me, me.sessionId);
  revalidatePath(PAGE);
  return { ok: true };
}

export async function regenerateRecoveryCodesAction(): Promise<AdminResult<{ codes: string[] }>> {
  const me = await requireUser();
  if (!(await recentlyAuthenticated())) return needsReauth();
  const codes = await regenerateRecoveryCodes(me);
  revalidatePath(PAGE);
  return { ok: true, data: { codes } };
}

// ───────── administrator accounts: Super Admin only, with a recent confirmation
async function manage<T extends object>(run: (me: AdminUser) => Promise<Outcome<T>>): Promise<({ ok: true } & T) | { ok: false; error: string; reauth?: true }> {
  const me = await requirePermission("security.users");
  if (!(await recentlyAuthenticated())) return needsReauth();
  const limit = await hitLimit(limitKey("admin-users", me.id), 30, 10 * 60_000);
  if (limit.limited) return fail("Too many changes in a short time. Wait a few minutes.");
  try {
    const r = await run(me);
    if (r.ok) revalidatePath(PAGE, "layout");
    return r;
  } catch (e) {
    return fail(isUniqueError(e) ? "An account with this email already exists." : await reportError("admin-users", e));
  }
}

/** `link` is shown once to the Super Admin, who passes it on. The path only: the screen adds its own address. */
export async function createAdminUserAction(input: NewAdminUserInput): Promise<AdminResult<{ link: string }>> {
  const r = await manage(async (me): Promise<Outcome<{ token: string }> & { fieldErrors?: Record<string, string[] | undefined> }> => {
    const parsed = newAdminUserSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    return createAdminUser(me, parsed.data);
  });
  return r.ok ? { ok: true, data: { link: `/admin/reset#${r.token}` } } : r;
}

export async function changeRoleAction(input: { userId: string; role: string }): Promise<AdminResult> {
  return manage(async (me) => {
    const parsed = changeRoleSchema.safeParse(input);
    return parsed.success ? changeAdminRole(me, parsed.data.userId, parsed.data.role) : zodFail(parsed.error);
  });
}

export async function setUserActiveAction(input: { userId: string; active: boolean }): Promise<AdminResult> {
  return manage(async (me) => {
    const parsed = userActiveSchema.safeParse(input);
    return parsed.success ? setAdminActive(me, parsed.data.userId, parsed.data.active) : zodFail(parsed.error);
  });
}

export async function resetUserMfaAction(userId: string): Promise<AdminResult> {
  return manage(async (me) => (validId(userId) ? resetAdminMfa(me, userId) : invalidId()));
}

export async function signOutUserAction(userId: string): Promise<AdminResult> {
  return manage(async (me) => (validId(userId) ? signOutAdmin(me, userId) : invalidId()));
}

export async function createResetLinkAction(userId: string): Promise<AdminResult<{ link: string }>> {
  const r = await manage(async (me) => (validId(userId) ? createAdminResetLink(me, userId) : invalidId()));
  return r.ok ? { ok: true, data: { link: `/admin/reset#${r.token}` } } : r;
}
