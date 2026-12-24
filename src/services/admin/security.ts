import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { audit, type AuditActor } from "@/lib/audit";
import { decryptSecret, encryptSecret, hashRecoveryCode, newRecoveryCodes, normaliseRecoveryCode, randomToken, sha256 } from "@/lib/auth/crypto";
import { changeSupabasePassword, checkAdminPassword } from "@/lib/auth/admin-password";
import { hashPassword } from "@/lib/auth/passwords";
import { passwordProblem } from "@/lib/auth/password-policy";
import { ADMIN_ROLES, ROLE_LABELS, isAdminRole, type AdminRole } from "@/lib/auth/permissions";
import { IDLE_MINUTES, revokeUserSessions } from "@/lib/auth/session";
import { newTotpSecret, otpauthUrl, verifyTotp } from "@/lib/auth/totp";
import { db } from "@/lib/db";
import type { AuditFilter } from "@/validations/security";

type Tx = Prisma.TransactionClient;
export type Outcome<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

// ───────── second factor
/**
 * Accepts the current authenticator code or an unused recovery code, and uses it up in the same step, so the same code
 * cannot be accepted twice even by two requests at once.
 */
export async function consumeSecondFactor(userId: string, code: string): Promise<"totp" | "recovery" | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { mfaSecret: true, mfaLastStep: true, mfaEnabledAt: true } });
  if (!user?.mfaEnabledAt || !user.mfaSecret) return null;
  const digits = code.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) {
    const step = verifyTotp(decryptSecret(user.mfaSecret, userId), digits, user.mfaLastStep);
    if (step === null) return null;
    const { count } = await db.user.updateMany({
      where: { id: userId, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }] },
      data: { mfaLastStep: step },
    });
    return count === 1 ? "totp" : null;
  }
  if (normaliseRecoveryCode(code).length !== 10) return null;
  const { count } = await db.mfaRecoveryCode.updateMany({
    where: { userId, codeHash: hashRecoveryCode(code, userId), usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1 ? "recovery" : null;
}

/** Starts (or continues) setting up an authenticator: the same secret is shown until it is confirmed. */
export async function beginMfaSetup(userId: string): Promise<{ secret: string; url: string }> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, mfaPendingSecret: true } });
  let secret: string | null = null;
  try {
    secret = user.mfaPendingSecret && decryptSecret(user.mfaPendingSecret, userId);
  } catch {
    secret = null; // the encryption key changed: start again
  }
  if (!secret) {
    secret = newTotpSecret();
    await db.user.update({ where: { id: userId }, data: { mfaPendingSecret: encryptSecret(secret, userId) } });
  }
  return { secret, url: otpauthUrl(secret, user.email) };
}

async function replaceRecoveryCodes(userId: string, tx: Tx): Promise<string[]> {
  const codes = newRecoveryCodes();
  await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
  await tx.mfaRecoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashRecoveryCode(c, userId) })) });
  return codes;
}

/** Switches MFA on once the app shows the right code. Returns the recovery codes, which are never shown again. */
export async function confirmMfaSetup(actor: AuditActor, code: string): Promise<Outcome<{ codes: string[] }>> {
  const user = await db.user.findUnique({ where: { id: actor.id }, select: { mfaPendingSecret: true } });
  if (!user?.mfaPendingSecret) return fail("Start the setup again.");
  const pending = user.mfaPendingSecret;
  const step = verifyTotp(decryptSecret(pending, actor.id), code.replace(/\s/g, ""), null);
  if (step === null) return fail("That code is not right. Check the time on your phone and enter the newest code.");
  return db.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: actor.id, mfaPendingSecret: pending },
      data: { mfaSecret: pending, mfaPendingSecret: null, mfaEnabledAt: new Date(), mfaLastStep: step },
    });
    if (count !== 1) return fail("Start the setup again.");
    const codes = await replaceRecoveryCodes(actor.id, tx);
    await audit({ action: "MFA_ENABLED", actor, entity: "User", entityId: actor.id, severity: "WARNING", summary: "Two-factor sign-in switched on" }, tx);
    return { ok: true as const, codes };
  });
}

export async function regenerateRecoveryCodes(actor: AuditActor): Promise<string[]> {
  return db.$transaction(async (tx) => {
    const codes = await replaceRecoveryCodes(actor.id, tx);
    await audit({ action: "MFA_RECOVERY_CODES", actor, entity: "User", entityId: actor.id, severity: "WARNING", summary: "New recovery codes created; the old ones stopped working" }, tx);
    return codes;
  });
}

async function clearMfa(userId: string, tx: Tx) {
  await tx.user.update({ where: { id: userId }, data: { mfaSecret: null, mfaPendingSecret: null, mfaEnabledAt: null, mfaLastStep: null } });
  await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
}

export async function disableMfa(actor: AuditActor, sessionId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    await clearMfa(actor.id, tx);
    await revokeUserSessions(actor.id, "MFA_CHANGED", { except: sessionId, tx });
    await audit({ action: "MFA_DISABLED", actor, entity: "User", entityId: actor.id, severity: "ALERT", summary: "Two-factor sign-in switched off" }, tx);
  });
}

// ───────── passwords
/** Our own password. An account that used Supabase stops using it: this is also the way back in when Supabase is not. */
async function setPassword(userId: string, password: string, tx: Tx) {
  await tx.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password), passwordChangedAt: new Date(), authUserId: null, authInvitedAt: null } });
  await tx.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
}

const SUPABASE_DOWN = "The sign-in service did not answer. Please try again in a few minutes.";

export async function changePassword(actor: AuditActor, sessionId: string, current: string, next: string): Promise<Outcome> {
  const user = await db.user.findUnique({ where: { id: actor.id }, select: { passwordHash: true, email: true, name: true, authUserId: true } });
  const checked = user ? await checkAdminPassword(current, user) : "wrong";
  if (checked === "unavailable") return fail(SUPABASE_DOWN);
  if (!user || checked !== "ok") {
    await audit({ action: "PASSWORD_CHANGE", actor, result: "FAILURE", severity: "WARNING", entity: "User", entityId: actor.id, summary: "Wrong current password" });
    return fail("Current password is incorrect.");
  }
  const problem = passwordProblem(next, [user.email.split("@")[0], user.name]);
  if (problem) return fail(problem);
  if (user.authUserId && (await changeSupabasePassword({ email: user.email, authUserId: user.authUserId }, current, next)) !== "ok") return fail(SUPABASE_DOWN);
  await db.$transaction(async (tx) => {
    if (user.authUserId) await tx.user.update({ where: { id: actor.id }, data: { passwordChangedAt: new Date() } });
    else await setPassword(actor.id, next, tx);
    await revokeUserSessions(actor.id, "PASSWORD_CHANGED", { except: sessionId, tx });
    await audit({ action: "PASSWORD_CHANGE", actor, entity: "User", entityId: actor.id, severity: "WARNING", summary: "Password changed; other devices signed out" }, tx);
  });
  return { ok: true };
}

const RESET_MINUTES = 30;
export const INVITE_HOURS = 24;
/** A password link a Super Admin makes for an existing account: shorter, since the person is already known and reachable. */
export const RESET_LINK_HOURS = 2;

/** A one-time link token. Only its hash is stored; older unused links stop working. */
export async function createResetToken(userId: string, minutes = RESET_MINUTES, tx: Tx = db): Promise<string> {
  const token = randomToken();
  await tx.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
  await tx.passwordResetToken.create({ data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + minutes * 60_000) } });
  return token;
}

/** Sets the new password with a reset link. Every session ends; a second factor, if any, is still asked at sign-in. */
export async function resetPasswordWithToken(token: string, password: string): Promise<Outcome> {
  const INVALID = "This link is not valid any more. Ask for a new one.";
  const row = await db.passwordResetToken.findUnique({
    where: { tokenHash: sha256(token) },
    select: { id: true, user: { select: { id: true, email: true, name: true, role: true, isActive: true } } },
  });
  if (!row || !row.user.isActive || !isAdminRole(row.user.role)) return fail(INVALID);
  const problem = passwordProblem(password, [row.user.email.split("@")[0], row.user.name]);
  if (problem) return fail(problem);
  return db.$transaction(async (tx) => {
    // claim the link first: of two requests at once, one wins
    const { count } = await tx.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (count !== 1) return fail(INVALID);
    await setPassword(row.user.id, password, tx);
    await revokeUserSessions(row.user.id, "PASSWORD_RESET", { tx });
    await audit({ action: "PASSWORD_RESET", actor: row.user, entity: "User", entityId: row.user.id, severity: "WARNING", summary: "Password set with a one-time link; all devices signed out" }, tx);
    return { ok: true as const };
  });
}

// ───────── administrator accounts (callers check security.users and a recent confirmation)
export async function listAdminUsers() {
  const rows = await db.user.findMany({
    where: { role: { in: [...ADMIN_ROLES] } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, mfaEnabledAt: true, createdAt: true,
      _count: { select: { sessions: { where: liveSession() } } },
    },
  });
  return rows.map(({ _count, ...u }) => ({ ...u, activeSessions: _count.sessions }));
}

function liveSession() {
  const now = Date.now();
  return { revokedAt: null, expiresAt: { gt: new Date(now) }, lastSeenAt: { gt: new Date(now - IDLE_MINUTES * 60_000) } };
}

export async function createAdminUser(actor: AuditActor, input: { name: string; email: string; role: AdminRole }): Promise<Outcome<{ userId: string; token: string }>> {
  if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) return fail("An account with this email already exists.");
  const passwordHash = await hashPassword(randomToken()); // unusable until they open the one-time link
  return db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { ...input, passwordHash }, select: { id: true } });
    const token = await createResetToken(user.id, INVITE_HOURS * 60, tx);
    await audit(
      { action: "ADMIN_CREATE", actor, entity: "User", entityId: user.id, severity: input.role === "SUPER_ADMIN" ? "ALERT" : "WARNING", summary: `New ${ROLE_LABELS[input.role]} account`, data: { role: input.role } },
      tx,
    );
    return { ok: true as const, userId: user.id, token };
  });
}

/** Locks the Super Admin rows, so two people cannot remove each other at the same moment and leave nobody in charge. */
async function othersInCharge(userId: string, tx: Tx): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "User" WHERE "role" = 'SUPER_ADMIN' AND "isActive" FOR UPDATE`;
  return rows.some((r) => r.id !== userId);
}

async function changeAccount(
  actor: AuditActor,
  userId: string,
  run: (u: { id: string; role: Role; isActive: boolean }, tx: Tx) => Promise<Outcome<{ summary: string; action: string; alert?: boolean; data?: Record<string, unknown> }>>,
): Promise<Outcome> {
  if (userId === actor.id) return fail("You cannot change your own account here. Ask another Super Admin.");
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true, isActive: true } });
    if (!user || !isAdminRole(user.role)) return fail("Account not found.");
    const r = await run(user, tx);
    if (!r.ok) return r;
    await revokeUserSessions(userId, r.action, { tx });
    await audit({ action: r.action, actor, entity: "User", entityId: userId, severity: r.alert ? "ALERT" : "WARNING", summary: r.summary, data: r.data }, tx);
    return { ok: true as const };
  });
}

const LAST_SUPER = "This is the last active Super Admin. Make someone else Super Admin first.";

export function changeAdminRole(actor: AuditActor, userId: string, role: AdminRole): Promise<Outcome> {
  return changeAccount(actor, userId, async (u, tx) => {
    if (u.role === role) return fail("The account already has this role.");
    if (u.role === "SUPER_ADMIN" && !(await othersInCharge(userId, tx))) return fail(LAST_SUPER);
    await tx.user.update({ where: { id: userId }, data: { role } });
    return { ok: true, action: "ROLE_CHANGE", alert: role === "SUPER_ADMIN" || u.role === "SUPER_ADMIN", summary: `Role changed from ${ROLE_LABELS[u.role]} to ${ROLE_LABELS[role]}`, data: { from: u.role, to: role } };
  });
}

export function setAdminActive(actor: AuditActor, userId: string, active: boolean): Promise<Outcome> {
  return changeAccount(actor, userId, async (u, tx) => {
    if (u.isActive === active) return fail(active ? "The account is already active." : "The account is already disabled.");
    if (!active && u.role === "SUPER_ADMIN" && !(await othersInCharge(userId, tx))) return fail(LAST_SUPER);
    await tx.user.update({ where: { id: userId }, data: { isActive: active } });
    if (!active) await tx.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
    return { ok: true, action: active ? "ADMIN_ENABLE" : "ADMIN_DISABLE", summary: active ? "Account enabled" : "Account disabled and signed out everywhere" };
  });
}

/** For someone who lost both their phone and their recovery codes. They set up a new authenticator at the next sign-in. */
export function resetAdminMfa(actor: AuditActor, userId: string): Promise<Outcome> {
  return changeAccount(actor, userId, async (_u, tx) => {
    await clearMfa(userId, tx);
    return { ok: true, action: "MFA_RESET", alert: true, summary: "Two-factor sign-in reset by a Super Admin" };
  });
}

export function signOutAdmin(actor: AuditActor, userId: string): Promise<Outcome> {
  return changeAccount(actor, userId, async () => ({ ok: true, action: "SESSIONS_REVOKED", summary: "Signed out on every device by a Super Admin" }));
}

export async function createAdminResetLink(actor: AuditActor, userId: string): Promise<Outcome<{ token: string }>> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true } });
  if (!user || !isAdminRole(user.role)) return fail("Account not found.");
  if (!user.isActive) return fail("Enable the account first.");
  return db.$transaction(async (tx) => {
    const token = await createResetToken(userId, RESET_LINK_HOURS * 60, tx);
    await audit({ action: "PASSWORD_LINK", actor, entity: "User", entityId: userId, severity: "WARNING", summary: "One-time password link created" }, tx);
    return { ok: true as const, token };
  });
}

// ───────── what the security screens show
export async function getSecurityOverview(userId: string) {
  const [user, codesLeft, sessions, history] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { lastLoginAt: true, mfaEnabledAt: true, passwordChangedAt: true, role: true } }),
    db.mfaRecoveryCode.count({ where: { userId, usedAt: null } }),
    db.adminSession.findMany({
      where: { userId, ...liveSession() },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, ip: true, userAgent: true, mfaAt: true },
    }),
    db.auditLog.findMany({
      where: { actorId: userId, action: { in: ["LOGIN", "LOGIN_NEW_DEVICE", "MFA_VERIFY", "LOGOUT"] } },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { id: true, createdAt: true, action: true, result: true, summary: true, ip: true },
    }),
  ]);
  return { user, codesLeft, sessions, history };
}

/** Ends one of the person's own sessions. The user id is part of the filter, so nobody can end someone else's. */
export async function revokeOwnSession(actor: AuditActor, sessionId: string): Promise<boolean> {
  const { count } = await db.adminSession.updateMany({ where: { id: sessionId, userId: actor.id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "REVOKED_BY_USER" } });
  if (count) await audit({ action: "SESSION_REVOKED", actor, entity: "AdminSession", entityId: sessionId, summary: "Signed out one device" });
  return count === 1;
}

const DAY = 24 * 60 * 60_000;
export async function getSecurityNotices() {
  const since = new Date(Date.now() - 7 * DAY);
  const [notices, failedLogins, denied, usersWithoutMfa] = await Promise.all([
    db.auditLog.findMany({ where: { severity: { in: ["WARNING", "ALERT"] }, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.auditLog.count({ where: { action: { in: ["LOGIN", "MFA_VERIFY"] }, result: "FAILURE", createdAt: { gte: since } } }),
    db.auditLog.count({ where: { result: "DENIED", createdAt: { gte: since } } }),
    db.user.count({ where: { role: { in: [...ADMIN_ROLES] }, isActive: true, mfaEnabledAt: null } }),
  ]);
  return { notices, failedLogins, denied, usersWithoutMfa };
}

const PAGE = 50;
export async function listAuditLog(f: AuditFilter) {
  const where: Prisma.AuditLogWhereInput = {
    ...(f.action && { action: f.action }),
    ...(f.severity && { severity: f.severity }),
    ...(f.result && { result: f.result }),
    ...(f.q && { OR: [{ summary: { contains: f.q, mode: "insensitive" as const } }, { entityId: f.q }, { requestId: f.q }, { entity: { equals: f.q, mode: "insensitive" as const } }] }),
  };
  const [total, rows, actions] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (f.page - 1) * PAGE, take: PAGE }),
    db.auditLog.findMany({ distinct: ["action"], orderBy: { action: "asc" }, select: { action: true } }),
  ]);
  const people = await db.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => (r.actorId ? [r.actorId] : [])))] } }, select: { id: true, name: true } });
  const names = new Map(people.map((p) => [p.id, p.name]));
  return {
    total,
    pages: Math.max(1, Math.ceil(total / PAGE)),
    actions: actions.map((a) => a.action),
    rows: rows.map((r) => ({ ...r, actorName: r.actorId ? (names.get(r.actorId) ?? "Removed account") : null })),
  };
}
