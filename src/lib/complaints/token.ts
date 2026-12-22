// Short-lived signed passes for the order support page. Customers have no accounts: proving the order number plus the
// email or phone used at checkout gives an "order" pass; creating a report gives an "upload" pass for its evidence.
import { SignJWT, jwtVerify } from "jose";
import { authSecret } from "@/lib/auth/token";

const AUDIENCE = "onespot-order-support";
const key = () => new TextEncoder().encode(authSecret());

export const ORDER_PASS_SECONDS = 30 * 60;
export const UPLOAD_PASS_SECONDS = 2 * 60 * 60;
/** A page can renew its order pass while in use, but never for longer than this after the order was looked up. */
export const ORDER_PASS_MAX_SECONDS = 2 * 60 * 60;

type OrderPass = { kind: "order"; orderId: string; since: number };
type UploadPass = { kind: "upload"; orderId: string; complaintId: string };

async function sign(payload: Record<string, string>, seconds: number): Promise<string> {
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setAudience(AUDIENCE).setIssuedAt().setExpirationTime(`${seconds}s`).sign(key());
}

async function read(token: unknown): Promise<Record<string, unknown> | null> {
  if (typeof token !== "string" || token.length > 2000) return null;
  try {
    return (await jwtVerify(token, key(), { algorithms: ["HS256"], audience: AUDIENCE })).payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** `since`: when the order was looked up (seconds); kept when the pass is renewed. */
export const signOrderPass = (orderId: string, since = Math.floor(Date.now() / 1000)) => sign({ kind: "order", orderId, since: String(since) }, ORDER_PASS_SECONDS);
export const signUploadPass = (orderId: string, complaintId: string) => sign({ kind: "upload", orderId, complaintId }, UPLOAD_PASS_SECONDS);

export async function readOrderPass(token: unknown): Promise<OrderPass | null> {
  const p = await read(token);
  const since = Number(p?.since);
  if (p?.kind !== "order" || typeof p.orderId !== "string" || !Number.isFinite(since)) return null;
  return Date.now() / 1000 - since > ORDER_PASS_MAX_SECONDS ? null : { kind: "order", orderId: p.orderId, since };
}

export async function readUploadPass(token: unknown): Promise<UploadPass | null> {
  const p = await read(token);
  return p?.kind === "upload" && typeof p.orderId === "string" && typeof p.complaintId === "string"
    ? { kind: "upload", orderId: p.orderId, complaintId: p.complaintId }
    : null;
}
