// Regression net for admin authorisation. Part 1 exercises the real guard functions with a fake session. Part 2 calls EVERY
// exported admin server action signed out, half signed in (second factor pending) and as each role, with a database that
// throws on any access: a role without the action's permission must be refused before the database is touched. New action
// files are picked up automatically; a new action must be added to EXPECTED on purpose.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_ROLES, can, mfaRequired, type Permission } from "@/lib/auth/permissions";

type SessionUser = { id: string; email: string; name: string; role: string; isActive: boolean; mfaEnabledAt: Date | null };
type FakeSession = { id: string; mfaAt: Date | null; reauthAt: Date | null; expiresAt: Date; user: SessionUser };
const h = vi.hoisted(() => ({ session: null as FakeSession | null, dbTouched: [] as string[], fuelxListing: false, requireMfa: true, audits: [] as { action: string; data?: { permission?: string } }[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/mfa-policy", () => ({
  get REQUIRE_MFA() {
    return h.requireMfa;
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Map(), cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("@/lib/auth/session", () => ({ REAUTH_MINUTES: 10, IDLE_MINUTES: 45, getSession: async () => h.session, startSession: vi.fn(), endSession: vi.fn(), revokeSession: vi.fn(), revokeUserSessions: vi.fn() }));
vi.mock("@/lib/audit", () => ({
  audit: async (entry: { action: string; data?: { permission?: string } }) => void h.audits.push(entry),
  reportError: async () => "Something went wrong.",
  errorLabel: () => "error",
  safeData: (v: unknown) => v,
}));
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    {
      get: (_t, model: string) => {
        if (h.fuelxListing && model === "performanceFitment") return { findFirst: async () => ({ id: "f1" }) };
        if (h.fuelxListing && model === "compatibility") return { findUnique: async () => ({ productId: "p1" }) };
        h.dbTouched.push(model);
        throw new Error(`db.${model} used`);
      },
    },
  ),
}));

import { getUserForApi, requirePermission, requireUser } from "@/lib/auth/guards";

const ROOT = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");
const signIn = (role: string, over: Partial<SessionUser> = {}, session: Partial<FakeSession> = {}) => {
  const now = new Date();
  h.session = { id: "s1", mfaAt: now, reauthAt: now, expiresAt: new Date(now.getTime() + 3_600_000), user: { id: "u1", email: "u@example.test", name: "U", role, isActive: true, mfaEnabledAt: now, ...over }, ...session };
};
/** password entered, authenticator code not yet */
const halfSignIn = (role: string) => signIn(role, {}, { mfaAt: null, reauthAt: null });

beforeEach(() => {
  h.session = null;
  h.dbTouched = [];
  h.fuelxListing = false;
  h.requireMfa = true;
  h.audits = [];
});

describe("guards", () => {
  it("sends signed-out and customer accounts to login, and a half signed-in one to the second factor", async () => {
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/login");
    signIn("CUSTOMER");
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/login");
    halfSignIn("ADMIN");
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/verify");
    signIn("ORDER_MANAGER", { mfaEnabledAt: null }, { mfaAt: null });
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/mfa-setup");
    signIn("ADMIN");
    await expect(requireUser()).resolves.toMatchObject({ role: "ADMIN", sessionId: "s1" });
  });

  it("optional two-factor lets a password alone in, but never skips the code of someone who has it on", async () => {
    h.requireMfa = false;
    for (const role of ADMIN_ROLES) {
      signIn(role, { mfaEnabledAt: null }, { mfaAt: null });
      await expect(requireUser(), role).resolves.toMatchObject({ role });
      halfSignIn(role);
      await expect(requireUser(), role).rejects.toThrow("REDIRECT /admin/verify");
    }
    signIn("CUSTOMER", { mfaEnabledAt: null }, { mfaAt: null });
    await expect(requireUser()).rejects.toThrow("REDIRECT /admin/login");
    signIn("STAFF", { mfaEnabledAt: null }, { mfaAt: null });
    await expect(requirePermission("security.users")).rejects.toThrow("REDIRECT /admin?denied=1");
  });

  it("checks the permission of the stored role and logs a refusal", async () => {
    signIn("STAFF");
    await expect(requirePermission("catalogue.approve")).rejects.toThrow("REDIRECT /admin?denied=1");
    expect(h.audits).toEqual([expect.objectContaining({ action: "ACCESS_DENIED", data: { permission: "catalogue.approve" } })]);
    await expect(requirePermission("products.edit")).resolves.toMatchObject({ role: "STAFF" });
    signIn("SUPER_ADMIN");
    await expect(requirePermission("security.users")).resolves.toMatchObject({ role: "SUPER_ADMIN" });
  });

  it("answers 401 / 403 / 200 for API routes", async () => {
    await expect(getUserForApi("catalogue.export")).resolves.toEqual({ user: null, status: 401 });
    halfSignIn("ADMIN");
    await expect(getUserForApi("catalogue.export")).resolves.toEqual({ user: null, status: 401 });
    signIn("SUPPORT");
    await expect(getUserForApi("catalogue.export")).resolves.toEqual({ user: null, status: 403 });
    signIn("ADMIN");
    await expect(getUserForApi("catalogue.export")).resolves.toMatchObject({ status: 200 });
  });
});

const ACTION_DIR = "src/actions/admin";
/** Sign-in and password reset: reachable without a session. */
const PUBLIC = ["auth:loginAction", "auth:logoutAction", "auth:requestPasswordResetAction", "auth:resetPasswordAction"];
/** The second-factor screens: need the password step, not the second factor. */
const PENDING = ["auth:verifyMfaAction", "auth:enableMfaAction"];
/** Own account: any fully signed-in admin. */
const SIGNED_IN = ["auth:confirmIdentityAction", "auth:changePasswordAction", "security:revokeSessionAction", "security:revokeOtherSessionsAction", "security:disableMfaAction", "security:regenerateRecoveryCodesAction"];

/** The permission each action asks for when called without input (see tests/admin-permissions.test.ts for input-dependent rules). */
const EXPECTED: Record<string, Permission> = {
  "catalog:saveCategoryAction": "taxonomy.edit",
  "catalog:deleteCategoryAction": "taxonomy.edit",
  "catalog:saveBrandAction": "taxonomy.edit",
  "catalog:deleteBrandAction": "products.delete",
  "catalogue:syncAction": "catalogue.edit",
  "catalogue:importSelectedAction": "catalogue.edit",
  "catalogue:importAllReadyAction": "catalogue.edit",
  "catalogue:resolveDuplicateAction": "catalogue.edit",
  "catalogue:uploadImagesAction": "catalogue.edit",
  "catalogue:approveSourcePricesAction": "catalogue.approve",
  "catalogue:publishAction": "products.publish",
  "catalogue:unpublishAction": "products.publish",
  "catalogue:archiveAction": "products.publish",
  "catalogue:setPriceAction": "products.price",
  "catalogue:useSourcePriceAction": "products.price",
  "catalogue:setFitmentVerifiedAction": "catalogue.approve",
  "catalogue:updateAuthorizationAction": "catalogue.approve",
  "content:saveModificationAction": "content.edit",
  "content:deleteModificationAction": "content.edit",
  "content:saveReviewAction": "reviews.manage",
  "content:toggleReviewApprovedAction": "reviews.manage",
  "content:deleteReviewAction": "reviews.manage",
  "crm:updateCustomerAction": "customers.edit",
  "crm:updateEnquiryAction": "enquiries.manage",
  "crm:deleteEnquiryAction": "enquiries.manage",
  "complaints:setComplaintStatusAction": "complaints.manage",
  "complaints:addComplaintNoteAction": "complaints.manage",
  "complaints:decideComplaintAction": "complaints.decide",
  "complaints:setManualReviewAction": "complaints.manage",
  "fuelx:saveFuelxRecordAction": "catalogue.edit",
  "fuelx:addEvidenceAction": "catalogue.edit",
  "fuelx:setFuelxStatusAction": "catalogue.edit",
  "fuelx:createFuelxListingAction": "catalogue.edit",
  "fuelx:setFuelxPriceAction": "catalogue.approve",
  "fuelx:setFuelxApprovalAction": "catalogue.approve",
  "fuelx:setFuelxPublishedAction": "catalogue.approve",
  "fuelx:setFuelxArchivedAction": "catalogue.approve",
  "fuelx:bulkFuelxAction": "catalogue.approve",
  "fuelx:reviewDuplicateAction": "catalogue.approve",
  "fuelx:uploadFuelxImagesAction": "catalogue.approve",
  "inventory:adjustStockAction": "inventory.edit",
  "media:listMediaAction": "media.view",
  "media:updateMediaAltAction": "media.upload",
  "media:deleteMediaAction": "media.delete",
  "motorcycles:saveMotorcycleBrandAction": "taxonomy.edit",
  "motorcycles:deleteMotorcycleBrandAction": "products.delete",
  "motorcycles:saveMotorcycleModelAction": "taxonomy.edit",
  "motorcycles:deleteMotorcycleModelAction": "products.delete",
  "orders:updateOrderStatusAction": "orders.update",
  "orders:updatePaymentStatusAction": "payments.record",
  "powertronic-images:setImagePermissionAction": "catalogue.approve",
  "powertronic-images:uploadImagesAction": "catalogue.approve",
  "powertronic-images:updateImageMetaAction": "catalogue.edit",
  "powertronic-images:deleteImageAction": "media.delete",
  "powertronic-images:importManifestAction": "catalogue.import",
  "powertronic:saveFitmentAction": "catalogue.edit",
  "powertronic:saveGenerationAction": "catalogue.edit",
  "powertronic:setListingPriceAction": "catalogue.approve",
  "powertronic:setListingApprovalAction": "catalogue.approve",
  "powertronic:setListingPublishedAction": "products.publish",
  "powertronic:bulkStatusAction": "catalogue.edit",
  "powertronic:bulkGenerationAction": "catalogue.edit",
  "powertronic:bulkPriceAction": "catalogue.approve",
  "powertronic:bulkApproveAction": "catalogue.approve",
  "powertronic:bulkActiveAction": "catalogue.edit",
  "powertronic:bulkPublishAction": "products.publish",
  "powertronic:createManufacturerAction": "taxonomy.edit",
  "powertronic:renameManufacturerAction": "taxonomy.edit",
  "powertronic:deleteManufacturerAction": "products.delete",
  "powertronic:syncListingsAction": "catalogue.import",
  "powertronic:applyPdfProvenanceAction": "catalogue.import",
  "powertronic:applyMatchingAction": "catalogue.import",
  "powertronic:importCsvAction": "catalogue.import",
  "products:checkProductUniqueAction": "products.content",
  "products:createProductAction": "products.edit",
  "products:updateProductAction": "products.content",
  "products:toggleProductActiveAction": "products.publish",
  "products:deleteProductAction": "products.delete",
  "products:saveVariantsAction": "products.edit",
  "security:createAdminUserAction": "security.users",
  "security:changeRoleAction": "security.users",
  "security:setUserActiveAction": "security.users",
  "security:resetUserMfaAction": "security.users",
  "security:signOutUserAction": "security.users",
  "security:createResetLinkAction": "security.users",
  "settings:saveSettingsAction": "settings.edit",
};

type Action = (...args: unknown[]) => Promise<unknown>;
const actions: { key: string; name: string; run: Action }[] = [];
for (const file of readdirSync(path.join(ROOT, ACTION_DIR))) {
  if (!/^\s*"use server"/.test(read(`${ACTION_DIR}/${file}`))) continue;
  const mod = file.replace(/\.ts$/, "");
  const exports = (await import(`../src/actions/admin/${mod}.ts`)) as Record<string, unknown>;
  for (const [name, fn] of Object.entries(exports)) if (typeof fn === "function") actions.push({ key: `${mod}:${name}`, name, run: fn as Action });
}
const guarded = actions.filter((a) => a.key in EXPECTED);
const outcome = (run: Action, ...args: unknown[]) => run(...args).then(() => "", (e: Error) => e.message);

describe("admin server actions", () => {
  it("every action is listed with the access it needs", () => {
    const known = new Set([...PUBLIC, ...PENDING, ...SIGNED_IN, ...Object.keys(EXPECTED)]);
    expect(actions.filter((a) => !known.has(a.key)).map((a) => a.key)).toEqual([]);
    for (const k of known) expect(actions.some((a) => a.key === k), k).toBe(true);
  });

  it.each(actions.filter((a) => !PUBLIC.includes(a.key)))("$key refuses a signed-out visitor before touching the database", async ({ run }) => {
    await expect(run()).rejects.toThrow("REDIRECT /admin/login");
    expect(h.dbTouched).toEqual([]);
  });

  it.each(actions.filter((a) => !PUBLIC.includes(a.key) && !PENDING.includes(a.key)))("$key refuses a half signed-in session before touching the database", async ({ run }) => {
    halfSignIn("SUPER_ADMIN");
    await expect(run()).rejects.toThrow("REDIRECT /admin/verify");
    expect(h.dbTouched).toEqual([]);
  });

  const cases = guarded.flatMap((a) => ADMIN_ROLES.map((role) => ({ ...a, role, permission: EXPECTED[a.key], allowed: can(role, EXPECTED[a.key]) })));

  it.each(cases.filter((c) => !c.allowed))("$key refuses $role ($permission) before touching the database", async ({ run, permission, role }) => {
    signIn(role);
    await expect(run()).rejects.toThrow("REDIRECT /admin?denied=1");
    expect(h.dbTouched).toEqual([]);
    expect(h.audits).toEqual([expect.objectContaining({ action: "ACCESS_DENIED", data: { permission } })]);
  });

  it.each(cases.filter((c) => c.allowed))("$key is open to $role", async ({ run, role }) => {
    signIn(role);
    // no arguments: validation may reject or the fake database may throw, but the guard must not redirect
    expect(await outcome(run)).not.toMatch(/^REDIRECT/);
  });

  it.each(SIGNED_IN.map((key) => ({ key, run: actions.find((a) => a.key === key)!.run })))("$key is open to every fully signed-in role", async ({ run }) => {
    for (const role of ADMIN_ROLES) {
      signIn(role);
      expect(await outcome(run)).not.toMatch(/^REDIRECT \/admin(\/login|\/verify|\?denied)/);
    }
  });

  it("a refund asks for payments.refund, which staff and order managers do not have", async () => {
    const pay = actions.find((a) => a.key === "orders:updatePaymentStatusAction")!.run;
    const refund = { orderId: "cm0000000000000000000000", paymentStatus: "REFUNDED" };
    for (const role of ADMIN_ROLES) {
      signIn(role, {}, { reauthAt: null });
      h.audits = [];
      h.dbTouched = [];
      const result = await outcome(pay, refund);
      if (can(role, "payments.refund")) expect(result, role).not.toMatch(/^REDIRECT/);
      else {
        expect(result, role).toBe("REDIRECT /admin?denied=1");
        expect(h.audits[0]?.data?.permission).toBe("payments.refund");
      }
      expect(h.dbTouched, role).toEqual([]); // refused, or asked to confirm identity first: nothing read
    }
  });

  it("roles that must use two-factor sign-in cannot skip enrolment", async () => {
    const roles = ADMIN_ROLES.filter((r) => mfaRequired(r));
    expect(roles).toContain("SUPER_ADMIN");
    for (const role of roles) {
      signIn(role, { mfaEnabledAt: null }, { mfaAt: null });
      await expect(actions.find((a) => a.key === "orders:updateOrderStatusAction")!.run()).rejects.toThrow("REDIRECT /admin/mfa-setup");
    }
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
  it("toggleProductActiveAction refuses STAFF for an ECU listing", async () => {
    signIn("STAFF");
    h.fuelxListing = true;
    const toggle = actions.find((a) => a.key === "products:toggleProductActiveAction")!.run;
    await expect(toggle("cm0000000000000000000000", false)).resolves.toMatchObject({ ok: false, error: expect.stringContaining("Only an admin") });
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
    expect(/await require(User|Permission)\(/.test(src) || onlyRedirects).toBe(true);
  });

  it("the panel layout is guarded too", () => expect(read("src/app/admin/(panel)/layout.tsx")).toMatch(/await require(User|Permission)\(/));

  it.each(files("src/app/api/admin", "route.ts"))("%s checks the user in every handler", (f) => {
    const src = read(f);
    const handlers = src.match(/export async function (GET|POST|PUT|PATCH|DELETE)/g) ?? [];
    expect(handlers.length).toBeGreaterThan(0);
    expect((src.match(/await getUserForApi\("[a-z]+\.[a-z]+"\)/g) ?? []).length).toBe(handlers.length);
  });
});
