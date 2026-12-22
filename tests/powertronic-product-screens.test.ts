// The general product screens must respect ECU listings and families: who may price them, and what may be deleted.
import { beforeEach, describe, expect, it, vi } from "vitest";

type P = { sku: string; price: number; powertronicListing: object | null; _count: { performanceFitments: number } };
const h = vi.hoisted(() => ({ role: "ADMIN", product: null as unknown, deleted: 0, priced: 0, enforced: [] as string[] }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requirePermission: async () => ({ id: "u1", role: h.role }), recentlyAuthenticated: async () => true }));
vi.mock("@/lib/audit", () => ({ audit: async () => {}, reportError: async () => "Something went wrong." }));
vi.mock("@/lib/rate-limit", () => ({ hitLimit: async () => ({ limited: false, count: 1, retryAfterSec: 1 }), limitKey: (...p: string[]) => p.join(":") }));
vi.mock("@/lib/db", () => {
  const none = { count: async () => 0 };
  const db = {
    product: { findUnique: async () => h.product, delete: async () => void h.deleted++ },
    performanceFitment: { findFirst: async () => (h.product as P | null)?.powertronicListing ?? null },
    priceChangeLog: none,
    inventoryLog: none,
    orderItem: none,
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db };
});
vi.mock("@/services/admin/pricing", async (original) => ({ ...(await original<object>()), setOnespotPrice: async () => (h.priced++, { ok: true, changes: 1 }) }));
vi.mock("@/services/admin/powertronic-gate", async (original) => ({ ...(await original<object>()), enforcePublishRules: async (_tx: unknown, ids: string[]) => (h.enforced.push(...ids), []) }));

import { setPriceAction } from "@/actions/admin/catalogue";
import { deleteProductAction } from "@/actions/admin/products";
import { FAMILY_SKUS } from "@/lib/ecu/families";

const product = (over: Partial<P> = {}): P => ({ sku: "RRP-1", price: 0, powertronicListing: null, _count: { performanceFitments: 0 }, ...over });
const listing = () => product({ sku: "RD-PT-ECU-001", powertronicListing: { id: "f1", ref: "PT-001", modelName: "Duke 390" } });

beforeEach(() => Object.assign(h, { role: "ADMIN", product: product(), deleted: 0, priced: 0, enforced: [] }));

describe("deleteProductAction", () => {
  it.each([
    ...FAMILY_SKUS.map((sku) => [sku, product({ sku })] as const),
    ["a renamed family product", product({ sku: "OTHER", _count: { performanceFitments: 173 } })] as const,
    ["a motorcycle listing", listing()] as const,
  ])("refuses %s before reaching the database", async (_, p) => {
    h.product = p;
    await expect(deleteProductAction("p1")).resolves.toMatchObject({ ok: false, error: expect.stringContaining("cannot be deleted") });
    expect(h.deleted).toBe(0);
  });

  it("still deletes an ordinary product and reports a missing one", async () => {
    await expect(deleteProductAction("p1")).resolves.toEqual({ ok: true });
    expect(h.deleted).toBe(1);
    h.product = null;
    await expect(deleteProductAction("p1")).resolves.toMatchObject({ ok: false, error: "Product not found." });
  });
});

describe("setPriceAction", () => {
  it("lets staff price ordinary products but not ECU listings", async () => {
    h.role = "STAFF";
    await expect(setPriceAction({ productId: "p1", price: 100 })).resolves.toMatchObject({ ok: true });
    h.product = listing();
    await expect(setPriceAction({ productId: "p1", price: 100 })).resolves.toMatchObject({ ok: false, error: expect.stringContaining("Only an admin") });
    expect(h.priced).toBe(1);
  });

  it("re-checks a published ECU listing after an admin changes its price here", async () => {
    await setPriceAction({ productId: "p1", price: 100 });
    expect(h.enforced).toEqual([]);
    h.product = listing();
    await expect(setPriceAction({ productId: "p1", price: 100 })).resolves.toMatchObject({ ok: true });
    expect(h.enforced).toEqual(["f1"]);
  });
});
