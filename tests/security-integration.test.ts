// The promises that only a real database can prove: one-time things are used once even by simultaneous requests.
// Runs only with SECURITY_TEST_DATABASE_URL pointing at a local throwaway copy that has all migrations.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = vi.hoisted(() => {
  const u = process.env.SECURITY_TEST_DATABASE_URL ?? "";
  if (u && !["localhost", "127.0.0.1"].includes(new URL(u).hostname)) throw new Error("SECURITY_TEST_DATABASE_URL must be local");
  // without a test database the suite is skipped; the client below only needs some address to be created
  process.env.DATABASE_URL = u || "postgresql://skip@localhost:1/skip";
  return u;
});
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => { throw new Error("no request"); } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "test" }), cookies: async () => ({ get: () => undefined, set: () => undefined }) }));

import { db } from "@/lib/db";
import { hitLimit } from "@/lib/rate-limit";
import { totpCode, totpStep } from "@/lib/auth/totp";
import { checkPassword } from "@/lib/auth/passwords";
import * as security from "@/services/admin/security";

const run = randomUUID().slice(0, 8);
const newUser = (role: "SUPER_ADMIN" | "ADMIN" | "SUPPORT") =>
  db.user.create({ data: { email: `${role}-${randomUUID()}@example.test`.toLowerCase(), name: "Test Person", role, passwordHash: "x" }, select: { id: true, role: true, email: true } });
const together = <T>(n: number, f: () => Promise<T>) => Promise.all(Array.from({ length: n }, f));

describe.skipIf(!url)("security against a real database", () => {
  const ids: string[] = [];
  const person = async (role: Parameters<typeof newUser>[0]) => {
    const u = await newUser(role);
    ids.push(u.id);
    return u;
  };
  beforeAll(async () => {
    await db.$queryRaw`SELECT 1`;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.rateLimit.deleteMany({ where: { key: { startsWith: `test-${run}` } } });
    await db.$disconnect();
  });

  it("counts parallel attempts one by one, and starts again after the window", async () => {
    const key = `test-${run}`;
    const hits = await together(30, () => hitLimit(key, 5, 60_000));
    expect(hits.map((h) => h.count).sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(hits.filter((h) => !h.limited)).toHaveLength(5);
    await db.rateLimit.update({ where: { key }, data: { resetAt: new Date(Date.now() - 1000) } });
    expect((await hitLimit(key, 5, 60_000)).count).toBe(1);
  });

  it("accepts an authenticator code and a recovery code once", async () => {
    const u = await person("ADMIN");
    const { secret } = await security.beginMfaSetup(u.id);
    expect((await security.beginMfaSetup(u.id)).secret).toBe(secret);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).mfaPendingSecret).not.toContain(secret);
    const set = await security.confirmMfaSetup(u, totpCode(secret, totpStep() - 1));
    if (!set.ok) throw new Error(set.error);
    expect(set.codes).toHaveLength(10);
    const code = totpCode(secret, totpStep());
    expect((await together(8, () => security.consumeSecondFactor(u.id, code))).filter(Boolean)).toEqual(["totp"]);
    expect((await together(8, () => security.consumeSecondFactor(u.id, set.codes[0]))).filter(Boolean)).toEqual(["recovery"]);
    const other = await person("ADMIN");
    expect(await security.consumeSecondFactor(other.id, set.codes[1])).toBeNull();
    await security.regenerateRecoveryCodes(u);
    expect(await security.consumeSecondFactor(u.id, set.codes[1])).toBeNull();
  });

  it("uses a password link once, ends every session, and refuses it when expired or for a disabled account", async () => {
    const u = await person("SUPPORT");
    const open = () => db.adminSession.create({ data: { userId: u.id, expiresAt: new Date(Date.now() + 60_000) } });
    await open();
    await open();
    const token = await security.createResetToken(u.id);
    const results = await together(5, () => security.resetPasswordWithToken(token, "violet tractor lamp 91"));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const row = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await checkPassword("violet tractor lamp 91", row.passwordHash)).toBe(true);
    expect(await db.adminSession.count({ where: { userId: u.id, revokedAt: null } })).toBe(0);
    const late = await security.createResetToken(u.id, -1);
    expect((await security.resetPasswordWithToken(late, "violet tractor lamp 92")).ok).toBe(false);
    const first = await security.createResetToken(u.id);
    await security.createResetToken(u.id);
    expect((await security.resetPasswordWithToken(first, "violet tractor lamp 93")).ok).toBe(false);
    const last = await security.createResetToken(u.id);
    await db.user.update({ where: { id: u.id }, data: { isActive: false } });
    expect((await security.resetPasswordWithToken(last, "violet tractor lamp 94")).ok).toBe(false);
  });

  it("never leaves the store without a Super Admin, even when two remove each other at once", async () => {
    await db.user.updateMany({ where: { role: "SUPER_ADMIN" }, data: { isActive: false } });
    const [a, b] = [await person("SUPER_ADMIN"), await person("SUPER_ADMIN")];
    const r = await Promise.all([security.setAdminActive(a, b.id, false), security.changeAdminRole(b, a.id, "SUPPORT")]);
    expect(r.filter((x) => x.ok).length).toBeLessThanOrEqual(1);
    expect(await db.user.count({ where: { role: "SUPER_ADMIN", isActive: true } })).toBeGreaterThanOrEqual(1);
    expect((await security.changeAdminRole(a, a.id, "ADMIN")).ok).toBe(false);
  });

  it("ends only the person's own session, and signs out on a role change", async () => {
    const [a, b] = [await person("SUPPORT"), await person("SUPER_ADMIN")];
    const s = await db.adminSession.create({ data: { userId: a.id, expiresAt: new Date(Date.now() + 60_000) } });
    expect(await security.revokeOwnSession(b, s.id)).toBe(false);
    expect((await security.changeAdminRole(b, a.id, "ORDER_MANAGER")).ok).toBe(true);
    expect((await db.adminSession.findUniqueOrThrow({ where: { id: s.id } })).revokedReason).toBe("ROLE_CHANGE");
  });

  it("keeps the audit log append-only", async () => {
    const row = await db.auditLog.findFirstOrThrow();
    await expect(db.auditLog.update({ where: { id: row.id }, data: { action: "X" } })).rejects.toThrow();
    await expect(db.auditLog.delete({ where: { id: row.id } })).rejects.toThrow();
    await expect(db.auditLog.deleteMany({})).rejects.toThrow();
    await expect(db.$executeRawUnsafe('TRUNCATE "AuditLog"')).rejects.toThrow();
  });
});
