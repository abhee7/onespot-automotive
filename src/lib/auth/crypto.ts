import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt } from "node:crypto";
import { authSecret } from "./token";

/**
 * Key for stored authenticator secrets. MFA_ENCRYPTION_KEY is preferred: with it, AUTH_SECRET can be changed (which signs
 * everyone out) without breaking anyone's authenticator. Without it the key is derived from AUTH_SECRET.
 */
function mfaKey(): Buffer {
  const own = process.env.MFA_ENCRYPTION_KEY?.trim();
  if (own && own.length < 32) throw new Error("MFA_ENCRYPTION_KEY must be at least 32 characters.");
  return Buffer.from(hkdfSync("sha256", own || authSecret(), "onespot", "mfa-secret-v1", 32));
}

/** AES-256-GCM. The user id is bound in, so a stored secret cannot be copied onto another account. */
export function encryptSecret(plain: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", mfaKey(), iv);
  cipher.setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function decryptSecret(stored: string, userId: string): string {
  const [v, iv, tag, body] = stored.split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new Error("Unreadable MFA secret");
  const decipher = createDecipheriv("aes-256-gcm", mfaKey(), Buffer.from(iv, "base64url"), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}

export const randomToken = () => randomBytes(32).toString("base64url");
/** For values that are already long and random (reset links). Never for passwords. */
export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

// Recovery codes: 10 characters of 32 symbols (50 bits), shown once, stored only as a keyed hash.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const RECOVERY_CODE_COUNT = 10;

export function newRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const c = Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    return `${c.slice(0, 5)}-${c.slice(5)}`;
  });
}

export const normaliseRecoveryCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const hashRecoveryCode = (code: string, userId: string) =>
  createHmac("sha256", mfaKey()).update(`${userId}:${normaliseRecoveryCode(code)}`).digest("hex");
