import "server-only";
import { mailClient } from "@/lib/account/client";
import { audit } from "@/lib/audit";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { revokeUserSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";

/** An invitation (scripts/admin-account.ts create) must be used within a day. */
export const INVITE_MS = 24 * 60 * 60 * 1000;

/**
 * Call it ONLY after Supabase accepted a one-time link sent to `email` and stored the new password. Connects an invited
 * administrator, or records the new password of one who is connected already. False when this is not an administrator.
 * Grants nothing by itself: the person still has to sign in at the admin, with the second factor.
 */
export async function adminPasswordSet(account: { authUserId: string; email: string }): Promise<boolean> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const roles = { role: { in: [...ADMIN_ROLES] } };
    const connected = await tx.user.findFirst({ where: { authUserId: account.authUserId, ...roles }, select: { id: true, role: true } });
    if (connected) {
      await tx.user.update({ where: { id: connected.id }, data: { passwordChangedAt: now } });
      await revokeUserSessions(connected.id, "PASSWORD_RESET", { tx });
      await audit({ action: "PASSWORD_RESET", actor: connected, entity: "User", entityId: connected.id, severity: "WARNING", summary: "Password set with an emailed Supabase link; all devices signed out" }, tx);
      return true;
    }
    const invited = { email: account.email.trim().toLowerCase(), isActive: true, authUserId: null, authInvitedAt: { gt: new Date(now.getTime() - INVITE_MS) }, ...roles };
    const user = await tx.user.findFirst({ where: invited, select: { id: true, role: true } });
    if (!user) return false;
    // claimed in one step, so two uses at once cannot both connect
    const { count } = await tx.user.updateMany({ where: { ...invited, id: user.id }, data: { authUserId: account.authUserId, authInvitedAt: null, passwordChangedAt: now } });
    if (count !== 1) return false;
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    await revokeUserSessions(user.id, "PASSWORD_RESET", { tx });
    await audit({ action: "ADMIN_SUPABASE_CONNECT", actor: user, entity: "User", entityId: user.id, severity: "ALERT", summary: "An invited administrator set a password; this account now signs in through Supabase" }, tx);
    return true;
  });
}

/** "Forgot password" for an administrator who uses Supabase or was invited to. False when Supabase refused to send. */
export async function sendAdminLink(user: { email: string; authUserId: string | null }): Promise<boolean> {
  const client = mailClient();
  if (!client) return false;
  const { error } = user.authUserId ? await client.auth.resetPasswordForEmail(user.email) : await client.auth.signInWithOtp({ email: user.email, options: { shouldCreateUser: true } });
  return !error;
}
