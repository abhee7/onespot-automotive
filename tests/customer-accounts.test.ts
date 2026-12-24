// Customer accounts: the real actions and the real Supabase library against a stand-in service, with cookies and the
// customer table in memory. The question behind most of these: can anyone get at orders without owning the mailbox?
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeSupabase } from "./support/fake-supabase";

type Row = { id: string; email: string; name: string; authUserId: string | null };
const world = vi.hoisted(() => ({ jar: new Map<string, { value: string; options?: Record<string, unknown> }>(), customers: [] as { id: string; email: string; name: string; authUserId: string | null }[], limited: new Set<string>(), later: [] as Promise<unknown>[] }));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    getAll: () => [...world.jar].map(([name, { value }]) => ({ name, value })),
    set: (name: string, value: string, options?: Record<string, unknown>) => void (options?.maxAge === 0 ? world.jar.delete(name) : world.jar.set(name, { value, options })),
    delete: (name: string) => void world.jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (f: () => Promise<unknown>) => void world.later.push(f()) }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(), reportError: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  clientIp: async () => "1.2.3.4",
  limitKey: (...p: string[]) => p.join(":"),
  clearLimit: vi.fn(),
  overLimit: async (scope: string) => world.limited.has(scope),
}));
// administrators are covered in admin-supabase.test.ts
vi.mock("@/services/admin/supabase-admin", () => ({ adminPasswordSet: async () => false }));
vi.mock("@/lib/db", () => {
  const find = (where: Partial<Row>) => world.customers.find((c) => (where.authUserId ? c.authUserId === where.authUserId : c.email === where.email)) ?? null;
  const customer = {
    findUnique: async ({ where }: { where: Partial<Row> }) => find(where),
    upsert: async ({ where, update, create }: { where: Partial<Row>; update: Partial<Row>; create: Omit<Row, "id"> }) => {
      const row = find(where);
      if (row) return Object.assign(row, update);
      const made = { id: `c${world.customers.length + 1}`, ...create };
      world.customers.push(made);
      return made;
    },
  };
  return { db: { customer, $transaction: async (f: (tx: unknown) => unknown) => f({ customer }) } };
});

import { createAccountAction, forgotAccountPasswordAction, setAccountPasswordAction, signInAction, signOutAction, signOutEverywhereAction } from "@/actions/account";
import { ACCOUNT_COOKIE, accountsEnabled } from "@/lib/account/config";
import { getAccount, requireAccount } from "@/lib/account/session";
import { proxy } from "@/proxy";
import { accountOrder, accountOrders, checkoutPrefill } from "@/services/account";
import { accountNext, readLinkHash } from "@/validations/account";

const PASS = "copper tyre lantern 42";
const OTHER = "violet gearbox monsoon 7";
let fake: Awaited<ReturnType<typeof startFakeSupabase>>;
const lastMail = () => fake.state.mails.at(-1)!;
const choose = (password = PASS, m = lastMail()) => setAccountPasswordAction({ type: m.type, token: m.token, password, confirm: password });
async function join(email: string, password = PASS) {
  expect(await createAccountAction({ name: "Asha Rider", email })).toEqual({ ok: true });
  expect(await choose(password)).toMatchObject({ ok: true });
}

beforeAll(async () => {
  fake = await startFakeSupabase();
});
afterAll(() => fake.close());
beforeEach(() => {
  process.env.SUPABASE_URL = fake.url;
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  process.env.CUSTOMER_ACCOUNTS = "on";
  world.jar.clear();
  world.customers.length = 0;
  world.limited.clear();
  world.later.length = 0;
  Object.assign(fake.state, { users: [], sessions: [], mails: [], down: false, expiresIn: 3600, refreshes: 0 });
  fake.state.links.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("switched off", () => {
  it("does nothing without settings, and refuses a secret key or an unencrypted address", async () => {
    delete process.env.SUPABASE_URL;
    expect(accountsEnabled()).toBe(false);
    expect((await createAccountAction({ name: "Asha", email: "a@example.com" })).ok).toBe(false);
    await expect(requireAccount()).rejects.toThrow("NOT FOUND");
    process.env.SUPABASE_URL = fake.url;
    process.env.CUSTOMER_ACCOUNTS = "";
    expect(accountsEnabled()).toBe(false);
    process.env.CUSTOMER_ACCOUNTS = "on";
    process.env.SUPABASE_URL = "http://shop.example.com";
    expect(accountsEnabled()).toBe(false);
    process.env.SUPABASE_URL = "https://x.supabase.co";
    process.env.SUPABASE_PUBLISHABLE_KEY = "sb_secret_abc";
    expect(accountsEnabled()).toBe(false);
    const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.y`;
    process.env.SUPABASE_PUBLISHABLE_KEY = jwt("service_role");
    expect(accountsEnabled()).toBe(false);
    process.env.SUPABASE_PUBLISHABLE_KEY = jwt("anon");
    expect(accountsEnabled()).toBe(true);
  });
});

describe("opening an account", () => {
  it("connects nothing until the emailed link is used, then signs in", async () => {
    world.customers.push({ id: "guest", email: "asha@example.com", name: "Asha K", authUserId: null });
    await createAccountAction({ name: "Someone", email: " Asha@Example.com " });
    expect(world.customers[0].authUserId).toBeNull();
    expect(await getAccount()).toBeNull();
    expect(await choose()).toEqual({ ok: true, data: { next: "/account" } });
    // the earlier guest orders belong to the same customer record, whose name is kept
    expect(await getAccount()).toEqual({ customerId: "guest", name: "Asha K", email: "asha@example.com" });
  });

  it("keeps the session where scripts cannot read it", async () => {
    await join("asha@example.com");
    const cookies = [...world.jar].filter(([n]) => n.startsWith(ACCOUNT_COOKIE));
    expect(cookies.length).toBeGreaterThan(0);
    for (const [, c] of cookies) expect(c.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("uses a link once, refuses made-up links, and does not spend the link on a weak password", async () => {
    await createAccountAction({ name: "Asha", email: "asha@example.com" });
    const weak = await choose("password1234");
    expect(weak).toMatchObject({ ok: false, fieldErrors: { password: expect.any(Array) } });
    expect((await choose()).ok).toBe(true);
    world.jar.clear();
    expect((await choose(OTHER)).ok).toBe(false);
    expect((await setAccountPasswordAction({ type: "email", token: "a".repeat(56), password: OTHER, confirm: OTHER })).ok).toBe(false);
    expect(await getAccount()).toBeNull();
  });

  it("answers the same whether the address is known or not", async () => {
    await join("asha@example.com");
    expect(await createAccountAction({ name: "Asha", email: "asha@example.com" })).toEqual(await createAccountAction({ name: "Asha", email: "new@example.com" }));
    expect(await forgotAccountPasswordAction({ email: "asha@example.com" })).toEqual(await forgotAccountPasswordAction({ email: "nobody@example.com" }));
    await Promise.all(world.later);
    expect(fake.state.mails.some((m) => m.to === "nobody@example.com")).toBe(false);
  });

  it("limits emails and ignores bots", async () => {
    await createAccountAction({ name: "Bot", email: "bot@example.com", website: "x" });
    expect(fake.state.mails).toHaveLength(0);
    world.limited.add("account-mail-to");
    expect((await createAccountAction({ name: "Asha", email: "asha@example.com" })).ok).toBe(false);
    expect((await forgotAccountPasswordAction({ email: "asha@example.com" })).ok).toBe(false);
    expect(fake.state.mails).toHaveLength(0);
  });
});

describe("someone else's email address", () => {
  it("gives nothing to an attacker who registered it at Supabase directly, even when Supabase confirms addresses by itself", async () => {
    world.customers.push({ id: "victim", email: "victim@example.com", name: "Victim", authUserId: null });
    fake.state.users.push({ id: "evil", email: "victim@example.com", password: OTHER, confirmed: true, metadata: {} });
    expect((await signInAction({ email: "victim@example.com", password: OTHER }, null)).ok).toBe(false);
    expect(world.customers[0].authUserId).toBeNull();
    expect(world.jar.size).toBe(0);
  });

  it("throws the attacker out when the real owner opens the account", async () => {
    fake.state.users.push({ id: "evil", email: "victim@example.com", password: OTHER, confirmed: true, metadata: {} });
    const { createClient } = await import("@supabase/supabase-js");
    const attacker = createClient(fake.url, "k", { auth: { persistSession: false } });
    expect((await attacker.auth.signInWithPassword({ email: "victim@example.com", password: OTHER })).error).toBeNull();
    await join("victim@example.com");
    expect((await attacker.auth.getUser()).error).not.toBeNull();
    world.jar.clear();
    expect((await signInAction({ email: "victim@example.com", password: OTHER }, null)).ok).toBe(false);
  });
});

describe("signing in and out", () => {
  it("signs in with the right password only, and goes only to our own pages", async () => {
    await join("asha@example.com");
    world.jar.clear();
    const wrong = await signInAction({ email: "asha@example.com", password: OTHER }, null);
    expect(wrong).toEqual(await signInAction({ email: "nobody@example.com", password: OTHER }, null));
    expect(await signInAction({ email: "asha@example.com", password: PASS }, "https://evil.example")).toEqual({ ok: true, data: { next: "/account" } });
    expect(await getAccount()).toMatchObject({ email: "asha@example.com" });
    expect(accountNext("/checkout")).toBe("/checkout");
    expect(accountNext("//evil.example/checkout")).toBe("/account");
  });

  it("ends the session at once, and forgets it here even when Supabase is down", async () => {
    await join("asha@example.com");
    const stolen = new Map(world.jar);
    await expect(signOutAction()).rejects.toThrow("REDIRECT /account/sign-in");
    expect(world.jar.size).toBe(0);
    for (const [k, v] of stolen) world.jar.set(k, v);
    expect(await getAccount()).toBeNull(); // a copied cookie is worthless after signing out
    await signInAction({ email: "asha@example.com", password: PASS }, null);
    fake.state.down = true;
    await expect(signOutEverywhereAction()).rejects.toThrow("REDIRECT");
    expect(world.jar.size).toBe(0);
  });

  it("resets a forgotten password and signs other devices out", async () => {
    await join("asha@example.com");
    const phone = new Map(world.jar);
    world.jar.clear();
    await forgotAccountPasswordAction({ email: "asha@example.com" });
    await Promise.all(world.later);
    expect(lastMail().type).toBe("recovery");
    expect((await choose(OTHER)).ok).toBe(true);
    world.jar.clear();
    for (const [k, v] of phone) world.jar.set(k, v);
    expect(await getAccount()).toBeNull();
  });

  it("says try again, not wrong password, when Supabase does not answer", async () => {
    fake.state.down = true;
    expect(await signInAction({ email: "asha@example.com", password: PASS }, null)).toMatchObject({ ok: false, error: expect.stringContaining("our side") });
  }, 15_000);
});

describe("orders", () => {
  const spy = () => {
    const calls: { where: Record<string, unknown> }[] = [];
    const run = async (a: { where: Record<string, unknown> }) => (calls.push(a), null);
    return { calls, db: { order: { findMany: run, findFirst: run } } as unknown as Parameters<typeof accountOrder>[0] };
  };
  it("always filters on the signed-in customer, and hides demo orders in a real shop", async () => {
    const { calls, db } = spy();
    await accountOrders(db, "c1", false);
    await accountOrder(db, "c1", "OSA-2026-000001", false);
    await accountOrder(db, "c1", "OSA-2026-000001", true);
    expect(calls[0].where).toEqual({ customerId: "c1", isDemo: false });
    expect(calls[1].where).toEqual({ customerId: "c1", isDemo: false, orderNumber: "OSA-2026-000001" });
    expect(calls[2].where).toEqual({ customerId: "c1", orderNumber: "OSA-2026-000001" });
  });
  it("suggests an address only from an order placed while signed in", async () => {
    const { calls, db } = spy();
    expect(await checkoutPrefill(db, { customerId: "c1", email: "asha@example.com" })).toEqual({ email: "asha@example.com" });
    expect(calls[0].where).toEqual({ customerId: "c1", placedByAccount: true });
  });
});

describe("proxy", () => {
  const visit = (path: string) => {
    const cookie = [...world.jar].map(([n, { value }]) => `${n}=${value}`).join("; ");
    return proxy(new NextRequest(`https://shop.example.com${path}`, { headers: { host: "shop.example.com", ...(cookie ? { cookie } : {}) } }));
  };
  it("renews an expired session on account pages only, for the page and for the browser", async () => {
    fake.state.expiresIn = 1; // the library renews anything about to expire
    await join("asha@example.com");
    fake.state.refreshes = 0;
    fake.state.expiresIn = 3600;
    expect((await visit("/shop")).headers.get("set-cookie")).toBeNull();
    expect(fake.state.refreshes).toBe(0);
    const res = await visit("/account");
    expect(fake.state.refreshes).toBe(1);
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`${ACCOUNT_COOKIE}.*HttpOnly`, "i"));
    expect(res.headers.get("cache-control")).toBe("no-store");
    const sent = res.cookies.getAll().filter((c) => c.value);
    for (const c of sent) expect(res.headers.get("x-middleware-request-cookie")).toContain(`${c.name}=`);
    world.jar.clear();
    for (const c of sent) world.jar.set(c.name, { value: c.value });
    expect(await getAccount()).toMatchObject({ email: "asha@example.com" });
  });
  it("asks nothing for visitors without a session", async () => {
    fake.state.down = true;
    expect((await visit("/account")).status).toBe(200);
  });
});

it("reads only our own kind of link", () => {
  expect(readLinkHash(`#recovery.${"a".repeat(56)}`)).toEqual({ type: "recovery", token: "a".repeat(56) });
  expect(readLinkHash("#email.short")).toBeNull();
  expect(readLinkHash(`#signup.${"a".repeat(56)}`)).toBeNull();
});
