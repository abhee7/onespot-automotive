// Who may do what in the admin: the role x permission matrix, refund and order rules, the field-level product rule and the
// price approval rule. The database, session and audit log are faked.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_ROLES, can, type Permission } from "@/lib/auth/permissions";
import { changedProductFields, productFieldRefusal, type StoredProduct } from "@/services/admin/product-fields";
import { setOnespotPrice } from "@/services/admin/pricing";
import { ORDER_TRANSITIONS, PAYMENT_TRANSITIONS, isRefundChange, type ProductInput } from "@/validations/admin";

const h = vi.hoisted(() => ({ role: "ADMIN", recent: true, db: {} as Record<string, unknown>, audits: [] as { action: string; data?: unknown }[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("@/lib/auth/guards", () => ({
  requirePermission: async (p: Permission) => {
    if (!can(h.role, p)) throw new Error("REDIRECT /admin?denied=1");
    return { id: "u1", email: "u@example.test", name: "U", role: h.role, sessionId: "s1" };
  },
  recentlyAuthenticated: async () => h.recent,
}));
vi.mock("@/lib/audit", () => ({ audit: async (e: { action: string; data?: unknown }) => void h.audits.push(e), reportError: async () => "Something went wrong." }));
vi.mock("@/lib/rate-limit", () => ({ hitLimit: async () => ({ limited: false, count: 1, retryAfterSec: 1 }), limitKey: (...p: string[]) => p.join(":") }));

import { deleteProductAction, updateProductAction } from "@/actions/admin/products";
import { saveSettingsAction } from "@/actions/admin/settings";
import { deleteMediaAction } from "@/actions/admin/media";

beforeEach(() => {
  h.role = "ADMIN";
  h.recent = true;
  h.audits = [];
  for (const k of Object.keys(h.db)) delete h.db[k];
});

describe("role x permission matrix", () => {
  // Y = allowed. Columns: SUPER_ADMIN, ADMIN, STAFF, INVENTORY_MANAGER, ORDER_MANAGER, CONTENT_MANAGER, SUPPORT
  const MATRIX: Record<string, string> = {
    "products.content": "YYY..Y.",
    "products.edit": "YYY....",
    "products.price": "YYY....",
    "products.publish": "YYY....",
    "products.delete": "YY.....",
    "taxonomy.edit": "YYY....",
    "inventory.edit": "YYYY...",
    "orders.update": "YYY.Y..",
    "payments.record": "YYY.Y..",
    "payments.refund": "YY.....",
    "customers.edit": "YYY....",
    "enquiries.manage": "YYY...Y",
    "reviews.manage": "YYY..Y.",
    "media.upload": "YYY..Y.",
    "media.delete": "YY.....",
    "content.edit": "YYY..Y.",
    "catalogue.edit": "YYY....",
    "catalogue.approve": "YY.....",
    "catalogue.import": "YY.....",
    "catalogue.export": "YYY....",
    "settings.edit": "YY.....",
    "settings.payments": "YY.....",
    "security.users": "Y......",
  };
  it("lists the roles in the order of the matrix", () => {
    expect([...ADMIN_ROLES]).toEqual(["SUPER_ADMIN", "ADMIN", "STAFF", "INVENTORY_MANAGER", "ORDER_MANAGER", "CONTENT_MANAGER", "SUPPORT"]);
  });
  it.each(Object.entries(MATRIX))("%s", (permission, row) => {
    expect(ADMIN_ROLES.map((r) => (can(r, permission as Permission) ? "Y" : ".")).join("")).toBe(row);
  });
  it("SUPER_ADMIN can do everything ADMIN can", () => {
    for (const p of Object.keys(MATRIX) as Permission[]) if (can("ADMIN", p)) expect(can("SUPER_ADMIN", p), p).toBe(true);
  });
  it("unknown roles and customers can do nothing", () => {
    for (const p of Object.keys(MATRIX) as Permission[]) {
      expect(can("CUSTOMER", p)).toBe(false);
      expect(can(undefined, p)).toBe(false);
    }
  });
});

describe("order and payment rules", () => {
  it("never reopens a closed order, and a shipped one can only be delivered or returned", () => {
    expect(ORDER_TRANSITIONS.CANCELLED).toEqual([]);
    expect(ORDER_TRANSITIONS.RETURNED).toEqual([]);
    expect(ORDER_TRANSITIONS.SHIPPED).toEqual(["DELIVERED", "RETURNED"]);
    expect(ORDER_TRANSITIONS.DELIVERED).toEqual(["SHIPPED", "RETURNED"]);
    // nothing reachable from shipped or delivered leads back to a cancel
    for (const from of ["SHIPPED", "DELIVERED"] as const) for (const to of ORDER_TRANSITIONS[from]) expect(ORDER_TRANSITIONS[to]).not.toContain("CANCELLED");
    // returned only after the goods left
    for (const from of ["PENDING", "CONFIRMED", "PROCESSING"] as const) expect(ORDER_TRANSITIONS[from]).not.toContain("RETURNED");
    for (const from of Object.keys(ORDER_TRANSITIONS) as (keyof typeof ORDER_TRANSITIONS)[]) expect(ORDER_TRANSITIONS[from]).not.toContain(from);
  });
  it("refunds only from paid; undoing a refund is a refund change too", () => {
    expect(PAYMENT_TRANSITIONS.UNPAID).toEqual(["PAID"]);
    expect(PAYMENT_TRANSITIONS.PAID).toContain("REFUNDED");
    expect(PAYMENT_TRANSITIONS.UNPAID).not.toContain("REFUNDED");
    expect(PAYMENT_TRANSITIONS.DEMO_UNPAID).toBeUndefined();
    expect(isRefundChange("PAID", "REFUNDED")).toBe(true);
    expect(isRefundChange("REFUNDED", "PAID")).toBe(true);
    expect(isRefundChange("UNPAID", "PAID")).toBe(false);
  });
});

const stored = (over: Partial<StoredProduct> = {}): StoredProduct => ({
  name: "Brake lever", slug: "brake-lever", sku: "BL-1", categoryId: "c1", brandId: null, price: 1000, compareAtPrice: null, stock: 5, lowStockThreshold: 2,
  shortDescription: "Short", description: "Long", specs: [], features: [], tags: [], isFeatured: false, isActive: true, hasVariants: false, images: [], compatibility: [], ...over,
});
const form = (over: Partial<ProductInput> = {}): ProductInput => ({
  name: "Brake lever", slug: "brake-lever", sku: "BL-1", categoryId: "c1", brandId: "", price: 1000, compareAtPrice: null, stock: 5, lowStockThreshold: 2,
  shortDescription: "Short", description: "Long", specs: [], features: [], tags: [], isFeatured: false, isActive: true, images: [], compatibility: [], ...over,
});

describe("field-level product rule", () => {
  it("names exactly the fields that differ", () => {
    expect(changedProductFields(stored(), form(), 5)).toEqual([]);
    expect(changedProductFields(stored(), form({ description: "New", price: 900, isActive: false }), 5)).toEqual(["description", "isActive", "price"]);
    // a sale while the form was open is not the editor's change; variant products ignore the form's stock
    expect(changedProductFields(stored({ stock: 3 }), form(), 5)).toEqual([]);
    expect(changedProductFields(stored({ hasVariants: true }), form({ stock: 99 }), 5)).toEqual([]);
  });

  it("lets a content manager change content fields only", () => {
    expect(productFieldRefusal("CONTENT_MANAGER", ["name", "description", "images", "specs", "features", "tags", "shortDescription"], false)).toBeNull();
    for (const f of ["price", "compareAtPrice", "stock", "sku", "slug", "categoryId", "brandId", "isActive", "compatibility", "isFeatured"] as const) {
      expect(productFieldRefusal("CONTENT_MANAGER", ["description", f], false), f).toMatch(/^Nothing was saved\. Your account cannot change/);
    }
  });

  it("keeps listing content with approvers, but lets staff stock and price a listing", () => {
    expect(productFieldRefusal("STAFF", ["stock", "price", "isFeatured"], true)).toBeNull();
    expect(productFieldRefusal("STAFF", ["description"], true)).toMatch(/Only an admin/);
    expect(productFieldRefusal("STAFF", ["isActive"], true)).toMatch(/Only an admin/);
    expect(productFieldRefusal("ADMIN", ["description", "isActive"], true)).toBeNull();
  });
});

describe("updateProductAction", () => {
  let updates: Record<string, unknown>[];
  beforeEach(() => {
    updates = [];
    const product = { ...stored(), powertronicListing: null, _count: { variants: 0 } };
    Object.assign(h.db, {
      $queryRaw: async () => [],
      $transaction: async (fn: (tx: unknown) => unknown) => fn(h.db),
      product: {
        findUnique: async () => structuredClone(product),
        findFirst: async () => null,
        update: async (q: { data: Record<string, unknown> }) => (updates.push(q.data), { ...product, ...q.data }),
      },
      productImage: { deleteMany: async () => ({ count: 0 }), findMany: async () => [] },
      compatibility: { deleteMany: async () => ({ count: 0 }) },
      inventoryLog: { create: async () => ({}) },
    });
  });

  it("saves a content manager's description and logs the field name", async () => {
    h.role = "CONTENT_MANAGER";
    await expect(updateProductAction("cm0000000000000000000000", form({ description: "Better" }), 5)).resolves.toEqual({ ok: true });
    expect(updates).toEqual([expect.objectContaining({ description: "Better" })]);
    expect(updates[0]).not.toHaveProperty("price");
    expect(h.audits).toEqual([expect.objectContaining({ action: "PRODUCT_UPDATE", data: expect.objectContaining({ fields: ["description"] }) })]);
  });

  it("refuses a content manager's price, stock or visibility change and saves nothing", async () => {
    h.role = "CONTENT_MANAGER";
    for (const over of [{ price: 900 }, { stock: 9 }, { isActive: false }, { sku: "BL-2" }]) {
      await expect(updateProductAction("cm0000000000000000000000", form({ description: "Better", ...over }), 5)).resolves.toMatchObject({ ok: false, error: expect.stringContaining("cannot change") });
    }
    expect(updates).toEqual([]);
  });

  it("is closed to roles without products.content", async () => {
    for (const role of ["INVENTORY_MANAGER", "ORDER_MANAGER", "SUPPORT"]) {
      h.role = role;
      await expect(updateProductAction("cm0000000000000000000000", form({ description: "Better" }), 5)).rejects.toThrow("REDIRECT");
    }
    expect(updates).toEqual([]);
  });
});

describe("price approval", () => {
  type Row = { id: string; price: number; compareAtPrice: number | null; purchaseCost: number | null; priceApproved: boolean; gstRatePercent: number | null; variants: { id: string; price: number; compareAtPrice: number | null; isActive: boolean }[] };
  let row: Row;
  let locked: number;
  const client = () =>
    ({
      $transaction: async (fn: (tx: unknown) => unknown) =>
        fn({
          $queryRaw: async () => (locked++, []),
          product: { findUnique: async () => structuredClone(row), update: async (q: { data: Partial<Row> }) => Object.assign(row, q.data) },
          productVariant: { update: async () => ({}) },
          priceChangeLog: { createMany: async () => ({}) },
        }),
    }) as unknown as Parameters<typeof setOnespotPrice>[3];

  beforeEach(() => {
    row = { id: "p1", price: 1000, compareAtPrice: null, purchaseCost: 600, priceApproved: true, gstRatePercent: 18, variants: [] };
    locked = 0;
  });

  it("locks the product row before reading the old price", async () => {
    await setOnespotPrice("p1", { price: 1100 }, "u1", client(), { canApprove: false });
    expect(locked).toBe(1);
  });

  it("a price change by someone who cannot approve withdraws the approval", async () => {
    await expect(setOnespotPrice("p1", { price: 1100 }, "u1", client(), { canApprove: false })).resolves.toMatchObject({ ok: true, approvalRemoved: true });
    expect(row).toMatchObject({ price: 1100, priceApproved: false, purchaseCost: 600 });
  });

  it("they cannot approve, nor set the purchase cost", async () => {
    row.priceApproved = false;
    await expect(setOnespotPrice("p1", { priceApproved: true }, "u1", client(), { canApprove: false })).resolves.toMatchObject({ ok: false, error: expect.stringContaining("Only an admin") });
    await expect(setOnespotPrice("p1", { purchaseCost: 1 }, "u1", client(), { canApprove: false })).resolves.toMatchObject({ ok: false, error: expect.stringContaining("purchase cost") });
    expect(row).toMatchObject({ priceApproved: false, purchaseCost: 600 });
  });

  it("an approver keeps or sets the approval", async () => {
    await expect(setOnespotPrice("p1", { price: 1100, priceApproved: true, purchaseCost: 700 }, "u1", client(), { canApprove: true })).resolves.toMatchObject({ ok: true, approvalRemoved: false });
    expect(row).toMatchObject({ price: 1100, priceApproved: true, purchaseCost: 700 });
  });
});

describe("deleting", () => {
  it("keeps a product that has price or stock history or orders", async () => {
    const deleted: string[] = [];
    const count = (n: number) => ({ count: async () => n });
    Object.assign(h.db, {
      product: { findUnique: async () => ({ sku: "BL-1", powertronicListing: null, _count: { performanceFitments: 0 } }), delete: async () => void deleted.push("p") },
      priceChangeLog: count(1),
      inventoryLog: count(0),
      orderItem: count(0),
      $transaction: async (fn: (tx: unknown) => unknown) => fn(h.db),
    });
    await expect(deleteProductAction("cm0000000000000000000000")).resolves.toMatchObject({ ok: false, error: expect.stringMatching(/hide it instead/i) });
    expect(deleted).toEqual([]);
    h.role = "STAFF";
    await expect(deleteProductAction("cm0000000000000000000000")).rejects.toThrow("REDIRECT");
  });

  it("refuses to delete an image that is still in use, and deletes nothing", async () => {
    const zero = { count: async () => 0 };
    const removed: string[] = [];
    Object.assign(h.db, {
      mediaAsset: { findUnique: async () => ({ id: "m1", url: "https://res.cloudinary.com/x/a.jpg", publicId: "a", provider: "CLOUDINARY" }), delete: async () => void removed.push("m1") },
      productImage: { count: async () => 2 },
      category: zero, brand: zero, motorcycleBrand: zero, motorcycle: zero, modification: zero, modificationImage: zero, storeSetting: zero, orderItem: zero,
      $transaction: async (fn: (tx: unknown) => unknown) => fn(h.db),
    });
    await expect(deleteMediaAction("cm0000000000000000000000")).resolves.toMatchObject({ ok: false, error: expect.stringContaining("used") });
    expect(removed).toEqual([]);
  });
});

describe("settings", () => {
  const FORM = {
    businessName: "Onespot", tagline: "", description: "", logoUrl: "", phone: "", whatsappNumber: "", email: "", addressLine: "", city: "Pune", state: "Maharashtra",
    businessHours: "", instagramUrl: "", facebookUrl: "", youtubeUrl: "", announcement: "", announcementEnabled: false, shippingFlatFee: 149, freeShippingThreshold: 4999, demoMode: true,
  };
  // empty optional text is stored as null
  const STORED = { ...FORM, id: "default", logoUrl: null, phone: null, whatsappNumber: null, email: null, addressLine: null, businessHours: null, instagramUrl: null, facebookUrl: null, youtubeUrl: null };
  let saved: Record<string, unknown>[];
  beforeEach(() => {
    saved = [];
    Object.assign(h.db, {
      storeSetting: { findUnique: async () => ({ ...STORED }), upsert: async (q: { update: Record<string, unknown> }) => void saved.push(q.update) },
      $transaction: async (fn: (tx: unknown) => unknown) => fn(h.db),
    });
  });

  it("switching off demo mode needs settings.payments and a fresh confirmation", async () => {
    const input = { ...FORM, demoMode: false };
    await expect(saveSettingsAction(FORM)).resolves.toEqual({ ok: true });
    expect(saved).toEqual([]); // nothing changed
    h.role = "STAFF";
    await expect(saveSettingsAction(input)).rejects.toThrow("REDIRECT");
    h.role = "ADMIN";
    h.recent = false;
    await expect(saveSettingsAction(input)).resolves.toMatchObject({ ok: false, reauth: true });
    h.recent = true;
    await expect(saveSettingsAction(input)).resolves.toMatchObject({ ok: true });
    expect(saved).toHaveLength(1);
    expect(h.audits).toEqual([expect.objectContaining({ action: "SETTINGS_PAYMENTS" })]);
  });
});
