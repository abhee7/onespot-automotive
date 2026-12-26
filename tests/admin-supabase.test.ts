// Administrators who sign in with a Supabase password: the real actions, services and Supabase library against the
// stand-in service. Who may get in: only an invited person who opened the emailed link, and only up to the second factor.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeSupabase } from "./support/fake-supabase";

type User = { id: string; email: string; name: string; role: string; isActive: boolean; passwordHash: string; authUserId: string | null; authInvitedAt: Date | null; mfaEnabledAt: Date | null; passwordChangedAt?: Date };
const w = vi.hoisted(() => ({ users: [] as never[], sessions: [] as unknown[], revoked: [] as string[], audits: [] as { action: string; result?: string }[], jar: new Map<string, string>(), customers: 0, requireMfa: true, later: [] as Promise<unknown>[] }));
const users = w.users as unknown as User[];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/mfa-policy", () => ({
  get REQUIRE_MFA() {
    return w.requireMfa;
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    getAll: () => [...w.jar].map(([name, value]) => ({ name, value })),
    set: (n: string, v: string, o?: { maxAge?: number }) => void (o?.maxAge === 0 ? w.jar.delete(n) : w.jar.set(n, v)),
    delete: (n: string) => void w.jar.delete(n),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  notFound: vi.fn(),
}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (f: () => Promise<unknown>) => void w.later.push(f()) }));
vi.mock("@/lib/audit", () => ({ audit: async (e: { action: string }) => void w.audits.push(e), reportError: vi.fn() }));
vi.mock("@/lib/email", () => ({ emailConfigured: () => false, sendEmail: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ getAuthState: vi.fn(), requireUser: async () => ({ id: "u1", role: "SUPER_ADMIN", sessionId: "s1" }) }));
vi.mock("@/lib/auth/session", () => ({
  IDLE_MINUTES: 30,
  endSession: vi.fn(),
  markReauthenticated: vi.fn(),
  startSession: async (id: string, o: object) => void w.sessions.push({ id, ...o }),
  revokeUserSessions: async (id: string) => void w.revoked.push(id),
}));
vi.mock("@/lib/request-meta", () => ({ requestMeta: async () => ({ ip: "local", userAgent: "test", requestId: "r" }) }));
vi.mock("@/lib/rate-limit", () => ({ clientIp: async () => "1.2.3.4", limitKey: (...p: string[]) => p.join(":"), clearLimit: vi.fn(), overLimit: async () => false, hitLimit: async () => ({ limited: false, count: 1, retryAfterSec: 0 }) }));
vi.mock("@/services/account", () => ({ linkAccount: async () => (w.customers++, { customerId: "c1", isNew: true }) }));
vi.mock("@/lib/db", () => {
  const rows = w.users as unknown as User[];
  const matches = (u: User, where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) => {
      const have = u[k as keyof User];
      if (k === "role") return (v as { in: string[] }).in.includes(have as string);
      if (k === "authInvitedAt") return !!have && (have as Date) > (v as { gt: Date }).gt;
      return have === v;
    });
  const find = async ({ where }: { where: Record<string, unknown> }) => {
    const u = rows.find((x) => matches(x, where));
    return u ? { ...u } : null;
  };
  const updateMany = async ({ where, data }: { where: Record<string, unknown>; data: Partial<User> }) => {
    const hit = rows.filter((x) => matches(x, where));
    hit.forEach((x) => Object.assign(x, data));
    return { count: hit.length };
  };
  const tx = {
    user: { findUnique: find, findFirst: find, update: updateMany, updateMany, create: async ({ data }: { data: Partial<User> }) => (rows.push({ id: "u-new", isActive: true, authUserId: null, authInvitedAt: null, mfaEnabledAt: null, ...data } as User), { id: "u-new" }) },
    adminSession: { findFirst: async () => null },
    passwordResetToken: { deleteMany: async () => ({ count: 0 }) },
    auditLog: { create: async ({ data }: { data: { action: string } }) => void w.audits.push(data) },
  };
  return { db: { ...tx, $transaction: async (f: (t: typeof tx) => unknown) => f(tx) } };
});

import { createAccountAction, setAccountPasswordAction, signInAction } from "@/actions/account";
import { changePasswordAction, confirmIdentityAction, loginAction, requestPasswordResetAction } from "@/actions/admin/auth";
import { renderToStaticMarkup } from "react-dom/server";
import ForgotPage from "@/app/admin/forgot/page";
import { hashPassword } from "@/lib/auth/passwords";
import { db } from "@/lib/db";
import { parseArgs, runAccountCommand, type Args } from "../scripts/admin-account";

const PASS = "copper tyre lantern 42";
const NEXT = "violet gearbox monsoon 7";
const OLD = "marble window seventeen fox";
const EMAIL = "owner@example.com";
let fake: Awaited<ReturnType<typeof startFakeSupabase>>;
let oldHash: string;
const person = (over: Partial<User> = {}): User => ({ id: "u1", email: EMAIL, name: "Rider", role: "SUPER_ADMIN", isActive: true, passwordHash: oldHash, authUserId: null, authInvitedAt: null, mfaEnabledAt: null, ...over });
const login = (password: string, email = EMAIL) => loginAction({ email, password }).catch((e: Error) => e.message);
async function openLink(password = PASS) {
  const m = fake.state.mails.at(-1)!;
  return setAccountPasswordAction({ type: m.type, token: m.token, password, confirm: password });
}
async function invite(argv = ["create", "--email", EMAIL, "--apply"], host = { url: "", host: "localhost", isLocal: true }) {
  const out: string[] = [];
  const { createClient } = await import("@supabase/supabase-js");
  const code = await runAccountCommand(db as never, parseArgs(argv) as Args, host, (l) => out.push(l), async (email) => {
    const { error } = await createClient(fake.url, "k", { auth: { persistSession: false } }).auth.signInWithOtp({ email });
    return error ? String(error.code) : null;
  });
  return { code, out: out.join("\n") };
}

beforeAll(async () => {
  fake = await startFakeSupabase();
  oldHash = await hashPassword(OLD);
});
afterAll(() => fake.close());
beforeEach(() => {
  process.env.SUPABASE_URL = fake.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  process.env.CUSTOMER_ACCOUNTS = "on";
  Object.assign(fake.state, { users: [], sessions: [], mails: [], down: false });
  users.length = 0;
  for (const list of [w.sessions, w.revoked, w.audits, w.later]) list.length = 0;
  w.jar.clear();
  w.customers = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a new administrator from the command line", () => {
  it("only says what it would do without --apply, and refuses a remote database without --allow-remote", async () => {
    expect((await invite(["create", "--email", EMAIL])).out).toContain("Dry run");
    expect((await invite(["create", "--email", EMAIL, "--apply"], { url: "", host: "live.example", isLocal: false })).code).toBe(2);
    expect(users).toHaveLength(0);
    expect(fake.state.mails).toHaveLength(0);
  });

  it("chooses the password from the email, then signs in only as far as the two-factor set-up", async () => {
    await invite();
    expect(users[0]).toMatchObject({ email: EMAIL, role: "SUPER_ADMIN", authUserId: null });
    expect(await login(PASS)).toMatchObject({ ok: false }); // not before the link is used
    expect(await openLink()).toEqual({ ok: true, data: { next: "/admin/login" } });
    expect(w.jar.size).toBe(0); // no customer session, no customer record
    expect(w.customers).toBe(0);
    expect(await login(PASS)).toBe("REDIRECT /admin/mfa-setup");
    expect(w.sessions).toEqual([{ id: "u1".replace("u1", users[0].id), full: false, mfa: false }]);
  });

  it("optional two-factor: the password alone opens the admin, unless the person has it on", async () => {
    w.requireMfa = false;
    try {
      await invite();
      await openLink();
      expect(await login(PASS)).toBe("REDIRECT /admin");
      expect(w.sessions).toEqual([{ id: users[0].id, full: true, mfa: false }]);
      users[0].mfaEnabledAt = new Date();
      expect(await login(PASS)).toMatch(/^REDIRECT \/admin\/verify/);
      expect(w.sessions[1]).toEqual({ id: users[0].id, full: false, mfa: false });
    } finally {
      w.requireMfa = true;
    }
  });

  it("asks for the second factor at every later sign-in", async () => {
    await invite();
    await openLink();
    users[0].mfaEnabledAt = new Date();
    expect(await login(PASS)).toMatch(/^REDIRECT \/admin\/verify/);
    expect(w.sessions).toEqual([{ id: users[0].id, full: false, mfa: false }]);
  });

  it("moves an existing administrator over, whose old password then stops working", async () => {
    users.push(person());
    await invite();
    expect(await login(OLD)).toMatch(/^REDIRECT/); // still fine until the link is used
    await openLink();
    expect(w.revoked).toContain("u1");
    expect(await login(OLD)).toMatchObject({ ok: false });
    expect(await login(PASS)).toMatch(/^REDIRECT/);
  });

  it("leaves customers and disabled accounts alone", async () => {
    users.push(person({ role: "CUSTOMER" }));
    expect((await invite()).code).toBe(1);
    users[0] = person({ isActive: false });
    expect((await invite()).code).toBe(1);
    expect(fake.state.mails).toHaveLength(0);
  });
});

describe("getting in without being invited", () => {
  it("a customer account with an administrator's email address does not connect to the admin", async () => {
    users.push(person());
    await createAccountAction({ name: "Someone", email: EMAIL });
    expect(await openLink()).toEqual({ ok: true, data: { next: "/account" } });
    expect(users[0].authUserId).toBeNull();
    expect(await login(PASS)).toMatchObject({ ok: false });
    expect(await login(OLD)).toMatch(/^REDIRECT/);
  });

  it("an invitation older than a day does nothing", async () => {
    await invite();
    users[0].authInvitedAt = new Date(Date.now() - 25 * 3600_000);
    await openLink();
    expect(users[0].authUserId).toBeNull();
  });

  it("another Supabase account with the same address is refused, even with its right password", async () => {
    fake.state.users.push({ id: "someone-else", email: EMAIL, password: PASS, confirmed: true, metadata: {} });
    users.push(person({ authUserId: "the-real-one" }));
    expect(await login(PASS)).toMatchObject({ ok: false, error: "Invalid email or password." });
    expect(w.sessions).toHaveLength(0);
    expect(fake.state.sessions).toHaveLength(0);
  });

  it("does not fall back to the old password when Supabase is down", async () => {
    users.push(person({ authUserId: "the-real-one" }));
    fake.state.down = true;
    expect(await login(OLD)).toMatchObject({ ok: false, error: expect.stringContaining("did not answer") });
    expect(w.sessions).toHaveLength(0);
  }, 15_000);

  it("a disabled administrator stays out", async () => {
    await invite();
    await openLink();
    users[0].isActive = false;
    expect(await login(PASS)).toMatchObject({ ok: false, error: "Invalid email or password." });
  });
});

describe("the forgotten-password page", () => {
  it("offers the form when only Supabase can send emails, and says so when nothing can", () => {
    expect(renderToStaticMarkup(ForgotPage())).toContain("Send link");
    process.env.SUPABASE_URL = "";
    expect(renderToStaticMarkup(ForgotPage())).toContain("Password emails are not set up");
  });

  it("sends a new link to someone invited, but not after the invitation ran out", async () => {
    await invite();
    await requestPasswordResetAction({ email: EMAIL });
    await Promise.all(w.later);
    expect(fake.state.mails).toHaveLength(2);
    expect(await openLink()).toEqual({ ok: true, data: { next: "/admin/login" } });
    users[0] = person({ authInvitedAt: new Date(Date.now() - 25 * 3600_000) });
    await requestPasswordResetAction({ email: EMAIL });
    await Promise.all(w.later);
    expect(fake.state.mails).toHaveLength(2);
  });
});

describe("later", () => {
  beforeEach(async () => {
    users.push(person());
    await invite();
    await openLink();
    w.revoked.length = 0;
  });

  it("confirms and changes the password at Supabase", async () => {
    expect(await confirmIdentityAction(NEXT)).toMatchObject({ ok: false });
    expect(await confirmIdentityAction(PASS)).toEqual({ ok: true });
    expect(await changePasswordAction({ currentPassword: NEXT, newPassword: NEXT, confirmPassword: NEXT } as never)).toMatchObject({ ok: false });
    expect(await changePasswordAction({ currentPassword: PASS, newPassword: NEXT, confirmPassword: NEXT } as never)).toEqual({ ok: true });
    expect(await login(PASS)).toMatchObject({ ok: false });
    expect(await login(NEXT)).toMatch(/^REDIRECT/);
  });

  it("sends the forgotten-password email through Supabase and signs every device out", async () => {
    expect(await requestPasswordResetAction({ email: EMAIL })).toEqual({ ok: true });
    await Promise.all(w.later);
    expect(fake.state.mails.at(-1)).toMatchObject({ to: EMAIL, type: "recovery" });
    expect(await openLink(NEXT)).toEqual({ ok: true, data: { next: "/admin/login" } });
    expect(w.revoked).toContain("u1");
    expect(await login(NEXT)).toMatch(/^REDIRECT/);
  });

  it("works while accounts for customers are off", async () => {
    process.env.CUSTOMER_ACCOUNTS = "";
    expect(await login(PASS)).toMatch(/^REDIRECT/);
    expect((await signInAction({ email: EMAIL, password: PASS }, null)).ok).toBe(false);
    expect((await createAccountAction({ name: "Someone", email: "x@example.com" })).ok).toBe(false);
  });
});
