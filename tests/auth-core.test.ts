// The security core in src/lib/auth and src/lib/{audit,rate-limit}, plus the account tool in scripts/admin-account.ts.
import { SignJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ sql: [] as { text: string; values: unknown[] }[], row: { count: 1, resetAt: new Date() }, deleted: [] as unknown[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));
vi.mock("@/lib/request-meta", () => ({ requestMeta: async () => ({ ip: "local", userAgent: null, requestId: "00000000-0000-4000-8000-000000000000" }) }));
vi.mock("@/lib/email", () => ({ sendSecurityAlert: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      h.sql.push({ text: strings.join("?"), values });
      return [h.row];
    }),
    rateLimit: { deleteMany: vi.fn(async (args: unknown) => void h.deleted.push(args)) },
  },
}));

import { safeData } from "@/lib/audit";
import { decryptSecret, encryptSecret, hashRecoveryCode, newRecoveryCodes, normaliseRecoveryCode, sha256 } from "@/lib/auth/crypto";
import { passwordProblem } from "@/lib/auth/password-policy";
import { ADMIN_ROLES, ALL_PERMISSIONS, ROLE_PERMISSIONS, can, isAdminRole, mfaRequired } from "@/lib/auth/permissions";

const policy = vi.hoisted(() => ({ required: true }));
vi.mock("@/lib/auth/mfa-policy", () => ({
  get REQUIRE_MFA() {
    return policy.required;
  },
}));
import { safeNext } from "@/lib/auth/safe-next";
import { SESSION_MAX_AGE, authSecret, signToken, verifyToken } from "@/lib/auth/token";
import { base32Decode, base32Encode, totpCode, totpStep, verifyTotp } from "@/lib/auth/totp";
import { clearLimit, hitLimit, limitKey } from "@/lib/rate-limit";
import { parseArgs, runAccountCommand } from "../scripts/admin-account";
import { describeDb } from "../scripts/security/db-target";

beforeEach(() => {
  h.sql = [];
  h.deleted = [];
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.MFA_ENCRYPTION_KEY;
});

describe("TOTP (RFC 6238, SHA-1)", () => {
  const SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

  it("encodes the RFC secret", () => {
    expect(SECRET).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode(SECRET).toString("ascii")).toBe("12345678901234567890");
  });

  // RFC 6238 appendix B, last six of the eight digits
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("time %i gives %s", (t, code) => {
    expect(totpCode(SECRET, totpStep(t * 1000))).toBe(code);
  });

  it("accepts one step of clock drift either way, not two", () => {
    const at = 1111111111 * 1000;
    const step = totpStep(at);
    for (const d of [-1, 0, 1]) expect(verifyTotp(SECRET, totpCode(SECRET, step + d), null, at)).toBe(step + d);
    for (const d of [-2, 2]) expect(verifyTotp(SECRET, totpCode(SECRET, step + d), null, at)).toBeNull();
  });

  it("refuses a code that was already used, and older ones", () => {
    const at = 1234567890 * 1000;
    const step = totpStep(at);
    const code = totpCode(SECRET, step);
    expect(verifyTotp(SECRET, code, step - 1, at)).toBe(step);
    expect(verifyTotp(SECRET, code, step, at)).toBeNull();
    expect(verifyTotp(SECRET, totpCode(SECRET, step - 1), step, at)).toBeNull();
  });

  it("refuses anything that is not six digits", () => {
    for (const c of ["", "12345", "1234567", "abcdef", "12 345", "１２３４５６"]) expect(verifyTotp(SECRET, c, null)).toBeNull();
  });
});

describe("stored authenticator secrets", () => {
  it("decrypt only for the account they were made for", () => {
    const stored = encryptSecret("JBSWY3DPEHPK3PXP", "user-a");
    expect(stored).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptSecret(stored, "user-a")).toBe("JBSWY3DPEHPK3PXP");
    expect(() => decryptSecret(stored, "user-b")).toThrow();
  });

  it("are different every time and detect tampering", () => {
    const [a, b] = [encryptSecret("S", "u"), encryptSecret("S", "u")];
    expect(a).not.toBe(b);
    const parts = a.split(".");
    parts[3] = Buffer.from([Buffer.from(parts[3], "base64url")[0] ^ 1]).toString("base64url"); // always a different byte
    expect(() => decryptSecret(parts.join("."), "u")).toThrow();
    expect(() => decryptSecret("v0.x.y.z", "u")).toThrow();
  });

  it("use MFA_ENCRYPTION_KEY when set, which must be long", () => {
    const old = encryptSecret("S", "u");
    process.env.MFA_ENCRYPTION_KEY = "k".repeat(40);
    expect(() => decryptSecret(old, "u")).toThrow(); // a different key: old secrets no longer open
    expect(decryptSecret(encryptSecret("S", "u"), "u")).toBe("S");
    process.env.MFA_ENCRYPTION_KEY = "short";
    expect(() => encryptSecret("S", "u")).toThrow("at least 32");
  });
});

describe("recovery codes", () => {
  it("are ten unique codes of the form XXXXX-XXXXX without look-alike characters", () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
  });

  it("are stored as a keyed hash per account, whatever the spelling", () => {
    const [code] = newRecoveryCodes();
    const hash = hashRecoveryCode(code, "u1");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(normaliseRecoveryCode(code));
    expect(hashRecoveryCode(` ${code.toLowerCase().replace("-", " ")} `, "u1")).toBe(hash);
    expect(hashRecoveryCode(code, "u2")).not.toBe(hash);
    expect(hash).not.toBe(sha256(`u1:${normaliseRecoveryCode(code)}`)); // keyed, not a plain hash
  });
});

describe("password policy", () => {
  it.each([
    ["short1!", "at least 12"],
    ["OnespotDemo@2026", "published"],
    ["onespotstaff@2026", "published"],
    ["aaaaaaaaaaaaaaaa", "different characters"],
    ["Password123456!", "common"],
    ["qwerty123456789", "common"],
    ["ravi.sharma-garage-2026", "name or email"],
    ["é".repeat(40), "at most 72"],
  ])("refuses %j", (pw, why) => {
    expect(passwordProblem(pw, ["ravi.sharma", "Ravi Sharma"])).toMatch(new RegExp(why, "i"));
  });

  it("accepts a long phrase of unrelated words", () => {
    expect(passwordProblem("copper lantern rides monsoon")).toBeNull();
    expect(passwordProblem("my motorcycle hates potholes")).toBeNull(); // a common word inside a long phrase is fine
  });
});

describe("safeNext (where to go after signing in)", () => {
  it.each([
    ["/admin/products", "/admin/products"],
    ["/admin/orders?status=NEW", "/admin/orders?status=NEW"],
    ["/admin", "/admin"],
  ])("keeps %s", (input, out) => expect(safeNext(input)).toBe(out));

  it.each([
    "/admin/..//evil.example",
    "/admin/../../evil.example",
    "/admin/%2e%2e/x",
    "//evil.example/admin",
    "/\\evil.example",
    "/admin\\..\\x",
    "https://evil.example/admin",
    "javascript:alert(1)",
    "/administrator",
    "/admin-evil",
    "/admin//evil.example",
    "/admin/login",
    "/admin/verify?next=/admin",
    "/admin/mfa-setup",
    "/admin/reset#token",
    "",
    null,
    42,
  ])("sends %j to /admin", (input) => expect(safeNext(input)).toBe("/admin"));
});

describe("session token", () => {
  const key = () => new TextEncoder().encode(authSecret());

  it("names the session and the person, and nothing else", async () => {
    const token = await signToken({ sub: "u1", sid: "s1" });
    expect(await verifyToken(token)).toEqual({ sub: "u1", sid: "s1" });
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    expect(payload.role).toBeUndefined();
    expect(payload.aud).toBe("onespot-admin");
    expect(payload.exp - payload.iat).toBe(SESSION_MAX_AGE);
  });

  it("refuses another audience, an expired token, no algorithm, a missing session id and tampering", async () => {
    const base = () => new SignJWT({ sid: "s1" }).setProtectedHeader({ alg: "HS256" }).setSubject("u1");
    const unsigned = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from('{"sub":"u1","sid":"s1","aud":"onespot-admin"}').toString("base64url")}.`;
    const bad = [
      await base().setAudience("other-app").setExpirationTime("1h").sign(key()),
      await base().setAudience("onespot-admin").setExpirationTime(Math.floor(Date.now() / 1000) - 10).sign(key()),
      await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setAudience("onespot-admin").setExpirationTime("1h").sign(key()),
      unsigned,
      // always a different signature (its last character can carry unused bits, so change the first)
      (await signToken({ sub: "u1", sid: "s1" })).replace(/\.([^.])([^.]*)$/, (_, c, rest) => `.${c === "A" ? "B" : "A"}${rest}`),
      undefined,
      "",
    ];
    for (const t of bad) expect(await verifyToken(t)).toBeNull();
  });
});

describe("permission matrix", () => {
  it("gives security.* to the Super Admin only", () => {
    for (const role of Object.keys(ROLE_PERMISSIONS)) {
      for (const p of ALL_PERMISSIONS.filter((x) => x.startsWith("security."))) expect(can(role, p), `${role} ${p}`).toBe(role === "SUPER_ADMIN");
    }
    expect(ALL_PERMISSIONS.every((p) => can("SUPER_ADMIN", p))).toBe(true);
  });

  it("denies unknown roles, inherited keys and customers", () => {
    for (const role of ["ROOT", "admin", "__proto__", "constructor", "toString", "", null, undefined, "CUSTOMER"]) {
      for (const p of ALL_PERMISSIONS) expect(can(role, p)).toBe(false);
    }
    expect(isAdminRole("CUSTOMER")).toBe(false);
    expect(isAdminRole("__proto__")).toBe(false);
  });

  it("only lists real permissions", () => {
    for (const list of Object.values(ROLE_PERMISSIONS)) for (const p of list) expect(ALL_PERMISSIONS).toContain(p);
  });

  it("requires two-factor sign-in of nobody when the shop makes it optional", () => {
    policy.required = false;
    for (const role of ADMIN_ROLES) expect(mfaRequired(role), role).toBe(false);
    policy.required = true;
  });

  it("requires two-factor sign-in, when the shop does, for every role that sees customers or money or manages accounts", () => {
    const sensitive = ["customers.view", "orders.view", "dashboard.finance", "settings.payments", "security.users"] as const;
    for (const role of ADMIN_ROLES) {
      expect(mfaRequired(role), role).toBe(sensitive.some((p) => can(role, p)));
    }
    for (const role of ["SUPER_ADMIN", "ADMIN", "STAFF", "ORDER_MANAGER", "SUPPORT"]) expect(mfaRequired(role), role).toBe(true);
    expect(mfaRequired("CUSTOMER")).toBe(false);
  });
});

describe("rate limiter, database path", () => {
  it("counts in one atomic statement and reports when the limit is passed", async () => {
    h.row = { count: 3, resetAt: new Date(Date.now() + 30_000) };
    const r = await hitLimit("login:abc", 2, 60_000);
    expect(r).toMatchObject({ limited: true, count: 3 });
    expect(r.retryAfterSec).toBeGreaterThanOrEqual(29);
    expect(r.retryAfterSec).toBeLessThanOrEqual(30);
    expect(h.sql[0].text).toMatch(/INSERT INTO "RateLimit"[\s\S]*ON CONFLICT \("key"\) DO UPDATE[\s\S]*RETURNING/);
    expect(h.sql[0].values[0]).toBe("login:abc"); // values are parameters, never pasted into the SQL
  });

  it("is not limited under the maximum", async () => {
    h.row = { count: 2, resetAt: new Date(Date.now() + 1000) };
    expect((await hitLimit("k", 2, 60_000)).limited).toBe(false);
  });

  it("falls back to the database when Redis fails, so limits never switch off", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example";
    process.env.UPSTASH_REDIS_REST_TOKEN = "t";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    h.row = { count: 7, resetAt: new Date(Date.now() + 1000) };
    expect((await hitLimit("k", 5, 60_000)).limited).toBe(true);
    expect(h.sql).toHaveLength(1);
    fetchMock.mockRestore();
    err.mockRestore();
  });

  it("clears a counter and keeps no personal data in keys", async () => {
    await clearLimit("login:abc");
    expect(h.deleted).toEqual([{ where: { key: "login:abc" } }]);
    const key = limitKey("login", "owner@example.com", "203.0.113.9");
    expect(key).toMatch(/^login:[0-9a-f]{32}$/);
    expect(key).not.toContain("example");
  });
});

describe("audit safeData", () => {
  it("hides secrets and personal details at any depth", () => {
    const out = safeData({
      role: "ADMIN",
      password: "p",
      newPassword: "p",
      passwordHash: "h",
      token: "t",
      mfaSecret: "s",
      otp: "1",
      recoveryCode: "r",
      apiKey: "k",
      cookie: "c",
      email: "a@b.c",
      phone: "9",
      name: "N",
      address: { line1: "x" },
      nested: { list: [{ email: "x@y.z", ok: 1 }] },
    }) as Record<string, unknown>;
    for (const k of ["password", "newPassword", "passwordHash", "token", "mfaSecret", "otp", "recoveryCode", "apiKey", "cookie", "email", "phone", "name", "address"]) expect(out[k], k).toBe("[hidden]");
    expect(out.role).toBe("ADMIN");
    expect(out.nested).toEqual({ list: [{ email: "[hidden]", ok: 1 }] });
  });

  it("cuts long text, long lists and deep nesting", () => {
    expect((safeData("x".repeat(1000)) as string).length).toBe(300);
    expect((safeData(Array.from({ length: 80 }, (_, i) => i)) as unknown[]).length).toBe(50);
    expect(JSON.stringify(safeData({ a: { b: { c: { d: { e: { f: 1 } } } } } }))).toContain("…");
    expect(safeData(new Date(0))).toBe("1970-01-01T00:00:00.000Z");
    expect(safeData(undefined)).toBeNull();
  });
});

describe("scripts/security/db-target.ts (local or not)", () => {
  it.each([
    ["postgresql://u:p@localhost:5432/x", true],
    ["postgresql://u:p@127.0.0.1/x", true],
    ["postgresql://u:p@[::1]/x", true],
    ["postgresql://u:p@ep-x.eu-west-2.aws.neon.tech/neondb?sslmode=require", false],
    ["postgresql://u:p@localhost/x?host=db.example.com", false], // the driver would connect to the host parameter
    ["postgresql://u:p@localhost.example.com/x", false],
    ["not a url", false],
  ])("%s is local: %s", (url, local) => {
    const t = describeDb(url);
    expect(t.isLocal).toBe(local);
    expect(t.host).not.toContain(":p@");
  });
});

describe("scripts/admin-account.ts", () => {
  type Call = [string, string, unknown];
  function fakeDb(user: { id: string; role: string; isActive: boolean; mfaEnabledAt: Date | null } | null) {
    const calls: Call[] = [];
    const model = (name: string) =>
      new Proxy({}, { get: (_t, op: string) => async (args: unknown) => (calls.push([name, op, args]), op === "findUnique" ? user : op === "findMany" ? [] : { count: 1 }) });
    const tx = { user: model("user"), adminSession: model("adminSession"), mfaRecoveryCode: model("mfaRecoveryCode"), passwordResetToken: model("passwordResetToken"), auditLog: model("auditLog") };
    return { calls, db: { ...tx, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } as never };
  }
  const local = { url: "", host: "localhost", isLocal: true };
  const remote = { url: "", host: "ep-x.neon.tech", isLocal: false };
  const staff = { id: "u1", role: "STAFF", isActive: true, mfaEnabledAt: new Date() };
  const writes = (calls: Call[]) => calls.filter(([, op]) => !op.startsWith("find"));
  const run = async (argv: string[], user: typeof staff | null, target = local) => {
    const { calls, db } = fakeDb(user);
    const out: string[] = [];
    const args = parseArgs(argv);
    if (typeof args === "string") throw new Error(args);
    const code = await runAccountCommand(db, args, target, (l) => out.push(l));
    return { code, calls, out: out.join("\n") };
  };

  it("checks its arguments", () => {
    expect(parseArgs([])).toMatch(/Usage/);
    expect(parseArgs(["make-super"])).toMatch(/--email/);
    expect(parseArgs(["make-super", "--email", " Owner@Example.com ", "--apply"])).toEqual({ command: "make-super", email: "owner@example.com", apply: true, allowRemote: false });
  });

  it("writes nothing without --apply", async () => {
    for (const cmd of ["make-super", "reset-link", "reset-mfa"]) {
      const r = await run([cmd, "--email", "a@b.c"], staff);
      expect(r.code).toBe(0);
      expect(writes(r.calls)).toEqual([]);
      expect(r.out).toContain("Dry run");
    }
  });

  it("needs --allow-remote to write to a remote database, and shows only its host", async () => {
    const refused = await run(["make-super", "--email", "a@b.c", "--apply"], staff, remote);
    expect(refused.code).toBe(2);
    expect(refused.calls).toEqual([]);
    expect(refused.out).toContain("ep-x.neon.tech");
    expect((await run(["make-super", "--email", "a@b.c", "--apply", "--allow-remote"], staff, remote)).code).toBe(0);
  });

  it("make-super changes the role, ends the sessions and logs it as the CLI", async () => {
    const r = await run(["make-super", "--email", "a@b.c", "--apply"], staff);
    expect(writes(r.calls).map(([m, op]) => `${m}.${op}`)).toEqual(["user.update", "adminSession.updateMany", "auditLog.create"]);
    expect(r.calls.find(([m, op]) => m === "user" && op === "update")![2]).toMatchObject({ where: { id: "u1" }, data: { role: "SUPER_ADMIN" } });
    expect(r.calls.find(([m]) => m === "auditLog")![2]).toMatchObject({ data: { action: "ROLE_CHANGE", actorRole: "CLI", severity: "ALERT", entityId: "u1" } });
  });

  it("refuses customers, unknown and disabled accounts", async () => {
    for (const user of [null, { ...staff, role: "CUSTOMER" }, { ...staff, isActive: false }]) {
      const r = await run(["make-super", "--email", "a@b.c", "--apply"], user);
      expect(r.code).toBe(1);
      expect(writes(r.calls)).toEqual([]);
    }
  });

  it("reset-link stores only the hash of the token it prints", async () => {
    const r = await run(["reset-link", "--email", "a@b.c", "--apply"], staff);
    const token = /\/admin\/reset#([A-Za-z0-9_-]+)/.exec(r.out)![1];
    const created = r.calls.find(([m, op]) => m === "passwordResetToken" && op === "create")![2] as { data: { tokenHash: string } };
    expect(created.data.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(r.calls)).not.toContain(token);
  });

  it("reset-mfa clears the factor and recovery codes and ends the sessions", async () => {
    const r = await run(["reset-mfa", "--email", "a@b.c", "--apply"], staff);
    expect(writes(r.calls).map(([m, op]) => `${m}.${op}`)).toEqual(["user.update", "mfaRecoveryCode.deleteMany", "adminSession.updateMany", "auditLog.create"]);
    expect(r.calls[1][2]).toMatchObject({ data: { mfaSecret: null, mfaEnabledAt: null, mfaLastStep: null } });
  });
});
