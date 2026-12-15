// Regression net for admin authorisation. Part 1 exercises the real guard functions with a fake session and user table.
// Part 2 calls EVERY exported admin server action as a signed-out visitor and as STAFF, with a database that throws on any
// access. New action files are picked up automatically; a new public action must be added to PUBLIC on purpose.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

type User = { id: string; email: string; name: string; role: string; isActive: boolean };
const h = vi.hoisted(() => ({ session: null as { sub: string; role: string } | null, user: null as User | null, dbTouched: [] as string[], fuelxListing: false }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Map(), cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => h.session, createSession: vi.fn(), deleteSession: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    {
      get: (_t, model: string) => {
        if (model === "user") return { findUnique: async () => h.user };
        if (h.fuelxListing && model === "performanceFitment") return { findFirst: async () => ({ id: "f1" }) };
        if (h.fuelxListing && model === "compatibility") return { findUnique: async () => ({ productId: "p1" }) };
        h.dbTouched.push(model);
        throw new Error(`db.${model} used`);
      },
    },
  ),
}));

import { getUserForApi, requireRole, requireUser } from "@/lib/auth/guards";

const ROOT = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");
const signIn = (role: string, over: Partial<User> = {}, tokenRole = role) => {
  h.session = { sub: "u1", role: tokenRole };
  h.user = { id: "u1", email: "u@example.test", name: "U", role, isActive: true, ...over };
};

beforeEach(() => {
  h.session = null;
  h.user = null;
  h.dbTouched = [];
  h.fuelxListing = false;
});

describe("guards", () => {
  it("sends signed-out, deleted, deactivated and customer accounts to login", async () => {
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/login");
    h.session = { sub: "gone", role: "ADMIN" };
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/login");
    signIn("ADMIN", { isActive: false });
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/login");
    signIn("CUSTOMER");
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/login");
  });

  it("uses the database role, not the role in the token", async () => {
    signIn("STAFF", {}, "ADMIN");
    await expect(requireRole(["ADMIN"])).rejects.toThrow("REDIRECT /admin?denied=1");
    await expect(requireRole(["ADMIN", "STAFF"])).resolves.toMatchObject({ role: "STAFF" });
  });

  it("answers 401 / 403 / 200 for API routes", async () => {
    await expect(getUserForApi(["ADMIN"])).resolves.toEqual({ user: null, status: 401 });
    signIn("STAFF");
    await expect(getUserForApi(["ADMIN"])).resolves.toEqual({ user: null, status: 403 });
    signIn("ADMIN");
    await expect(getUserForApi(["ADMIN"])).resolves.toMatchObject({ status: 200 });
  });
});

const ACTION_DIR = "src/actions/admin";
const PUBLIC = ["loginAction", "logoutAction"];
/** pricing, permissions, imports and settings: an owner decision */
const ADMIN_ONLY = [
  "applyMatchingAction", "applyPdfProvenanceAction", "approveSourcePricesAction", "bulkApproveAction", "bulkPriceAction", "deleteImageAction", "importCsvAction",
  "importManifestAction", "saveSettingsAction", "setImagePermissionAction", "setListingApprovalAction", "setListingPriceAction", "syncListingsAction",
  "powertronic-images:uploadImagesAction", "updateAuthorizationAction",
  "bulkFuelxAction", "reviewDuplicateAction", "setFuelxApprovalAction", "setFuelxArchivedAction", "setFuelxPriceAction", "setFuelxPublishedAction", "uploadFuelxImagesAction",
];

type Action = (...args: unknown[]) => Promise<unknown>;
const actions: { key: string; name: string; run: Action }[] = [];
for (const file of readdirSync(path.join(ROOT, ACTION_DIR))) {
  if (!/^\s*"use server"/.test(read(`${ACTION_DIR}/${file}`))) continue;
  const mod = file.replace(/\.ts$/, "");
  const exports = (await import(`../src/actions/admin/${mod}.ts`)) as Record<string, unknown>;
  for (const [name, fn] of Object.entries(exports)) {
    if (typeof fn === "function" && !PUBLIC.includes(name)) actions.push({ key: `${mod}:${name}`, name, run: fn as Action });
  }
}
const isAdminOnly = (a: { key: string; name: string }) => ADMIN_ONLY.includes(a.key) || ADMIN_ONLY.includes(a.name);

describe("admin server actions", () => {
  it("finds the actions", () => {
    expect(actions.length).toBeGreaterThanOrEqual(50);
    for (const k of ADMIN_ONLY) expect(actions.some((a) => a.key === k || a.name === k), k).toBe(true);
  });

  it.each(actions)("$key refuses a signed-out visitor before touching the database", async ({ run }) => {
    await expect(run()).rejects.toThrow("REDIRECT /admin/login");
    expect(h.dbTouched).toEqual([]);
  });

  it.each(actions.filter(isAdminOnly))("$key refuses STAFF", async ({ run }) => {
    signIn("STAFF");
    await expect(run()).rejects.toThrow("REDIRECT /admin?denied=1");
    expect(h.dbTouched).toEqual([]);
  });

  it.each(actions.filter((a) => !isAdminOnly(a)))("$key is open to STAFF", async ({ run }) => {
    signIn("STAFF");
    // no arguments: validation may reject or throw, but the guard must not redirect
    const outcome = await run().then(() => "", (e: Error) => e.message);
    expect(outcome).not.toMatch(/^REDIRECT/);
  });
});

describe("FuelX listings on the general catalogue screen", () => {
  const catalogue = (name: string) => actions.find((a) => a.key === `catalogue:${name}`)!.run;
  it.each(["publishAction", "unpublishAction", "archiveAction"])("%s refuses STAFF for a FuelX listing", async (name) => {
    signIn("STAFF");
    h.fuelxListing = true;
    await expect(catalogue(name)(["p1"])).resolves.toMatchObject({ ok: false, error: expect.stringContaining("Only an admin") });
    expect(h.dbTouched).toEqual([]);
  });
  it("setFitmentVerifiedAction refuses STAFF for a FuelX listing", async () => {
    signIn("STAFF");
    h.fuelxListing = true;

    await expect(catalogue("setFitmentVerifiedAction")("c1", true)).resolves.toMatchObject({ ok: false, error: expect.stringContaining("Only an admin") });
    expect(h.dbTouched).toEqual([]);
  });
});

function files(dir: string, name: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`, name) : e.name === name ? [`${dir}/${e.name}`] : []));
}

describe("admin pages and API routes (source check)", () => {
  it.each(files("src/app/admin/(panel)", "page.tsx"))("%s calls a guard or only redirects", (f) => {
    const src = read(f);
    const onlyRedirects = /redirect\("\/admin\/[a-z-]+"\)/.test(src) && !/@\/(lib\/db|services)/.test(src);
    expect(/await require(User|Role)\(/.test(src) || onlyRedirects).toBe(true);
  });

  it("the panel layout is guarded too", () => expect(read("src/app/admin/(panel)/layout.tsx")).toMatch(/await requireUser\(/));

  it.each(files("src/app/api/admin", "route.ts"))("%s checks the user in every handler", (f) => {
    const src = read(f);
    const handlers = src.match(/export async function (GET|POST|PUT|PATCH|DELETE)/g) ?? [];
    expect(handlers.length).toBeGreaterThan(0);
    expect((src.match(/await getUserForApi\(/g) ?? []).length).toBe(handlers.length);
  });
});
