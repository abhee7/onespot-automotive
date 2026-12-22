// JWT helpers without next/headers, so the proxy and server code can share them.
import { SignJWT, jwtVerify } from "jose";

const PROD = process.env.NODE_ENV === "production";
/** The __Host- prefix makes the browser refuse the cookie unless it is Secure, host-only and for the whole site. */
export const SESSION_COOKIE = PROD ? "__Host-onespot_session" : "onespot_session";
export const SESSION_MAX_AGE = 60 * 60 * 8; // 8 hours, then sign in again
const AUDIENCE = "onespot-admin";

/** The cookie only names a session. Role, second factor and validity are always read from the database. */
export type SessionPayload = { sub: string; sid: string };

export function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (PROD && (!secret || secret.length < 32)) {
    throw new Error("AUTH_SECRET is missing or shorter than 32 characters. Set a long random value in the production environment.");
  }
  return secret || "onespot-dev-only-secret-change-me-0000000000";
}

const secretKey = () => new TextEncoder().encode(authSecret());

export async function signToken({ sub, sid }: SessionPayload): Promise<string> {
  return new SignJWT({ sid })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifyToken(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"], audience: AUDIENCE });
    if (!payload.sub || typeof payload.sid !== "string") return null;
    return { sub: payload.sub, sid: payload.sid };
  } catch {
    return null;
  }
}
