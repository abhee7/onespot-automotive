import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { can, isAdminRole, mfaRequired, type Permission } from "./permissions";
import { REAUTH_MINUTES, getSession, type ActiveSession } from "./session";

export type AdminUser = { id: string; email: string; name: string; role: Role; sessionId: string };

/** Where a signed-in person stands: ready, or still owing the second factor. */
export type AuthStage = "ready" | "verify" | "enrol";

export function stageOf(s: ActiveSession): AuthStage {
  if (s.user.mfaEnabledAt) return s.mfaAt ? "ready" : "verify";
  return mfaRequired(s.user.role) ? "enrol" : "ready";
}

const toUser = (s: ActiveSession): AdminUser => ({ id: s.user.id, email: s.user.email, name: s.user.name, role: s.user.role, sessionId: s.id });

/** Anyone who passed the password step, with their stage. Only the sign-in and second-factor screens use this. */
export const getAuthState = cache(async (): Promise<{ user: AdminUser; stage: AuthStage; session: ActiveSession } | null> => {
  const s = await getSession();
  if (!s || !isAdminRole(s.user.role)) return null; // customers can never enter the admin
  return { user: toUser(s), stage: stageOf(s), session: s };
});

/** The fully signed-in admin user with the role stored now, or null. */
export async function getCurrentUser(): Promise<AdminUser | null> {
  const state = await getAuthState();
  return state?.stage === "ready" ? state.user : null;
}

/** Pages, layouts and actions: sends anyone who is not fully signed in to the step they are missing. */
export async function requireUser(): Promise<AdminUser> {
  const state = await getAuthState();
  if (!state) redirect("/admin/login");
  if (state.stage === "verify") redirect("/admin/verify");
  if (state.stage === "enrol") redirect("/admin/mfa-setup");
  return state.user;
}

async function denied(user: AdminUser, permission: Permission): Promise<void> {
  await audit({ action: "ACCESS_DENIED", actor: user, result: "DENIED", severity: "WARNING", summary: `Refused: needs ${permission}`, data: { permission } });
}

/** Every admin page and action names the permission it needs. Without it: logged, and back to the overview. */
export async function requirePermission(permission: Permission): Promise<AdminUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) {
    await denied(user, permission);
    redirect("/admin?denied=1");
  }
  return user;
}

/** For route handlers: the caller answers with 401/403 JSON. */
export async function getUserForApi(permission: Permission): Promise<{ user: AdminUser; status: 200 } | { user: null; status: 401 | 403 }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, status: 401 };
  if (!can(user.role, permission)) {
    await denied(user, permission);
    return { user: null, status: 403 };
  }
  return { user, status: 200 };
}

/**
 * High-risk actions: true when the person proved who they are in the last few minutes. When false, return `needsReauth()`
 * (src/actions/admin/result.ts) and the screen asks for the authenticator code or password, then repeats the action.
 */
export async function recentlyAuthenticated(): Promise<boolean> {
  const s = await getSession();
  return !!s?.reauthAt && Date.now() - s.reauthAt.getTime() < REAUTH_MINUTES * 60_000;
}
