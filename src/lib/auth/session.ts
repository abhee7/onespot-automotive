import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { requestMeta } from "@/lib/request-meta";
import { SESSION_COOKIE, SESSION_MAX_AGE, signToken, verifyToken } from "./token";

/** Signed out after this long without any request. */
export const IDLE_MINUTES = 45;
/** A password alone opens a session only long enough to enter the second factor. */
const PENDING_MINUTES = 15;
/** High-risk actions ask again when the person last proved who they are longer ago than this. */
export const REAUTH_MINUTES = 10;

const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;

export type ActiveSession = {
  id: string;
  mfaAt: Date | null;
  reauthAt: Date | null;
  expiresAt: Date;
  user: { id: string; email: string; name: string; role: Role; isActive: boolean; mfaEnabledAt: Date | null };
};

/**
 * Starts a new session and gives the browser a new cookie. The session the browser had before is ended, so a session id
 * from before signing in (or before the second factor) is never reused.
 * `full: false` is the short session between the password and the second factor.
 */
export async function startSession(userId: string, opts: { full: boolean; mfa: boolean }): Promise<void> {
  const { ip, userAgent } = await requestMeta();
  const jar = await cookies();
  const old = await verifyToken(jar.get(SESSION_COOKIE)?.value);
  if (old) await revokeSession(old.sid, "ROTATED");
  const now = new Date();
  const maxAge = opts.full ? SESSION_MAX_AGE : PENDING_MINUTES * 60;
  const row = await db.adminSession.create({
    data: {
      userId,
      ip,
      userAgent,
      expiresAt: new Date(now.getTime() + maxAge * 1000),
      mfaAt: opts.mfa ? now : null,
      reauthAt: opts.full ? now : null,
    },
    select: { id: true },
  });
  jar.set(SESSION_COOKIE, await signToken({ sub: userId, sid: row.id }), { ...cookieOptions, maxAge });
}

/** The live session behind the cookie with its user as stored now, or null when expired, idle, revoked or disabled. */
export const getSession = cache(async (): Promise<ActiveSession | null> => {
  const token = await verifyToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!token) return null;
  const s = await db.adminSession.findUnique({
    where: { id: token.sid },
    select: {
      id: true,
      userId: true,
      mfaAt: true,
      reauthAt: true,
      expiresAt: true,
      lastSeenAt: true,
      revokedAt: true,
      user: { select: { id: true, email: true, name: true, role: true, isActive: true, mfaEnabledAt: true } },
    },
  });
  const now = Date.now();
  if (!s || s.userId !== token.sub || s.revokedAt || s.expiresAt.getTime() <= now) return null;
  if (now - s.lastSeenAt.getTime() > IDLE_MINUTES * 60_000 || !s.user.isActive) return null;
  // once a minute is enough, and the condition keeps a session revoked meanwhile untouched
  if (now - s.lastSeenAt.getTime() > 60_000) {
    await db.adminSession.updateMany({ where: { id: s.id, revokedAt: null }, data: { lastSeenAt: new Date(now) } });
  }
  return { id: s.id, mfaAt: s.mfaAt, reauthAt: s.reauthAt, expiresAt: s.expiresAt, user: s.user };
});

export async function revokeSession(id: string, reason: string): Promise<void> {
  await db.adminSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: reason } });
}

/** Ends every session of a person, optionally keeping the one they are using. Pass `tx` to end them with the change that caused it. */
export async function revokeUserSessions(userId: string, reason: string, opts: { except?: string; tx?: Prisma.TransactionClient } = {}): Promise<number> {
  const { count } = await (opts.tx ?? db).adminSession.updateMany({
    where: { userId, revokedAt: null, ...(opts.except ? { id: { not: opts.except } } : {}) },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
  return count;
}

/** Logs out: ends the session on the server as well as removing the cookie. Returns who it was. */
export async function endSession(reason = "LOGOUT"): Promise<{ id: string } | null> {
  const jar = await cookies();
  const token = await verifyToken(jar.get(SESSION_COOKIE)?.value);
  if (token) await revokeSession(token.sid, reason);
  jar.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return token ? { id: token.sub } : null;
}

export async function markReauthenticated(sessionId: string): Promise<void> {
  await db.adminSession.updateMany({ where: { id: sessionId, revokedAt: null }, data: { reauthAt: new Date() } });
}
