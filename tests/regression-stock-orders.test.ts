// Regression net for the admin stock paths (adjust, order cancel, product form, variants editor). The database, session
// guard and Next cache are mocked. `it.fails` marks a CONFIRMED BUG: the assertion states the correct behaviour, so the
// test starts failing (and must become a plain `it`) once the bug is fixed.
import { beforeEach, describe, expect, it, vi } from "vitest";

type V = { id: string; title: string; stock: number; isActive: boolean; sourceVariantId: string | null };
type Item = { productId: string | null; variantId: string | null; quantity: number };
type StockWrite = number | { increment: number } | undefined;

const h = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  requireRole: vi.fn(async () => ({ id: "admin1", role: "ADMIN" })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: h.requireRole }));

import { adjustStockAction } from "@/actions/admin/inventory";
import { updateOrderStatusAction } from "@/actions/admin/orders";
import { saveVariantsAction, updateProductAction } from "@/actions/admin/products";
import type { ProductInput } from "@/validations/admin";

const state = { product: { id: "p1", stock: 0 }, variants: [] as V[], order: { id: "o1", orderNumber: "OSA-1", status: "CONFIRMED", items: [] as Item[] }, logs: [] as Record<string, unknown>[] };
/** runs once, between a read and the write that depends on it: another request committing in between */
let afterRead: (() => unknown) | null = null;
const interleave = async () => {
  const fn = afterRead;
  afterRead = null;
  await fn?.();
};
const applyStock = (row: { stock: number }, s: StockWrite) => {
  if (typeof s === "number") row.stock = s;
  else if (s) row.stock += s.increment;
};
const variantById = (id: string) => state.variants.find((v) => v.id === id);

beforeEach(() => {
  state.product = { id: "p1", stock: 5 };
  state.variants = [];
  state.order = { id: "o1", orderNumber: "OSA-1", status: "CONFIRMED", items: [{ productId: "p1", variantId: null, quantity: 2 }] };
  state.logs = [];
  afterRead = null;

  const none = async () => [];
  const db = {
    $queryRaw: none,
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    order: {
      findUnique: async () => {
        const snapshot = structuredClone(state.order);
        await interleave();
        return snapshot;
      },
      update: async (q: { data: { status: string } }) => void (state.order.status = q.data.status),
      updateMany: async (q: { where: { status?: string | { not?: string } }; data: { status: string } }) => {
        const want = q.where.status;
        const ok = want === undefined || (typeof want === "string" ? state.order.status === want : state.order.status !== want.not);
        if (ok) state.order.status = q.data.status;
        return { count: ok ? 1 : 0 };
      },
    },
    product: {
      findUnique: async () => {
        const snapshot = structuredClone({ ...state.product, name: "Brake lever", powertronicListing: null, compatibility: [], variants: state.variants, _count: { variants: state.variants.length } });
        await interleave();
        return snapshot;
      },
      findFirst: async () => null,
      update: async (q: { data: { stock?: StockWrite } }) => {
        await interleave();
        applyStock(state.product, q.data.stock);
      },
    },
    productVariant: {
      findUnique: async (q: { where: { id: string } }) => structuredClone(variantById(q.where.id) ?? null),
      findUniqueOrThrow: async (q: { where: { id: string } }) => structuredClone(variantById(q.where.id)!),
      findMany: async () => structuredClone(state.variants),
      update: async (q: { where: { id: string }; data: Partial<Omit<V, "stock">> & { stock?: StockWrite } }) => {
        const v = variantById(q.where.id)!;
        const { stock, ...rest } = q.data;
        Object.assign(v, rest);
        applyStock(v, stock);
      },
    },
    productImage: { deleteMany: none, findMany: none },
    compatibility: { deleteMany: none },
    motorcycle: { findMany: none },
    inventoryLog: { create: async (q: { data: Record<string, unknown> }) => void state.logs.push(q.data) },
  };
  Object.assign(h.db, db);
});

const v = (id: string, stock: number, isActive = true): V => ({ id, title: id.toUpperCase(), stock, isActive, sourceVariantId: null });
const cancel = () => updateOrderStatusAction({ orderId: "o1", status: "CANCELLED" });

describe("adjustStockAction", () => {
  const adjust = (over: object) => adjustStockAction({ productId: "p1", mode: "delta", quantity: 1, reason: "RESTOCK", note: "", ...over });

  it("adjusts a simple product and logs before/after", async () => {
    await expect(adjust({ quantity: 3 })).resolves.toEqual({ ok: true, data: { newStock: 8 } });
    expect(state.product.stock).toBe(8);
    expect(state.logs).toEqual([expect.objectContaining({ change: 3, previousStock: 5, newStock: 8, userId: "admin1" })]);
  });

  it("adjusts the chosen variant and re-totals the product from active variants", async () => {
    state.variants = [v("a", 2), v("b", 3), v("c", 9, false)];
    await expect(adjust({ variantId: "a", mode: "set", quantity: 10 })).resolves.toMatchObject({ ok: true });
    expect(variantById("a")!.stock).toBe(10);
    expect(state.product.stock).toBe(13);
  });

  it("asks for a variant when there are several, and never goes below 0", async () => {
    state.variants = [v("a", 2), v("b", 3)];
    await expect(adjust({})).resolves.toMatchObject({ ok: false, fieldErrors: { variantId: expect.any(Array) } });
    await expect(adjust({ variantId: "a", quantity: -3 })).resolves.toMatchObject({ ok: false, error: "Stock cannot go below 0." });
    expect(variantById("a")!.stock).toBe(2);
    expect(state.logs).toEqual([]);
  });
});

describe("cancelling an order", () => {
  it("returns product stock once and then locks the order", async () => {
    await expect(cancel()).resolves.toEqual({ ok: true });
    expect(state.product.stock).toBe(7);
    await expect(updateOrderStatusAction({ orderId: "o1", status: "CONFIRMED" })).resolves.toMatchObject({ ok: false });
    await cancel();
    expect(state.product.stock).toBe(7);
  });

  it("returns a variant line to that variant and re-totals the product", async () => {
    state.variants = [v("a", 1), v("b", 4)];
    state.order.items = [{ productId: "p1", variantId: "a", quantity: 2 }];
    await cancel();
    expect(variantById("a")!.stock).toBe(3);
    expect(state.product.stock).toBe(7);
    expect(state.logs).toEqual([expect.objectContaining({ change: 2, previousStock: 1, newStock: 3, reason: "CANCELLATION", orderId: "o1" })]);
  });

  it("ignores lines whose product was deleted, and other status changes leave stock alone", async () => {
    state.order.items = [{ productId: null, variantId: null, quantity: 2 }];
    await cancel();
    expect(state.product.stock).toBe(5);
    state.order.status = "CONFIRMED";
    state.order.items = [{ productId: "p1", variantId: null, quantity: 2 }];
    await updateOrderStatusAction({ orderId: "o1", status: "SHIPPED" });
    expect(state.product.stock).toBe(5);
  });

  // BUG (orders.ts:18-21, 55): the status is checked on an unlocked read and then written unconditionally.
  it.fails("BUG: two simultaneous cancels return the stock only once", async () => {
    afterRead = cancel; // a second click commits after the first request has read status CONFIRMED
    await cancel();
    expect(state.product.stock).toBe(7);
  });

  // BUG (orders.ts:39-40): product stock is written as an absolute value computed from an earlier read.
  it.fails("BUG: a sale during a cancel is not lost", async () => {
    const order = (h.db.order as { findUnique: () => Promise<unknown> }).findUnique;
    (h.db.order as { findUnique: () => Promise<unknown> }).findUnique = async () => {
      const row = await order();
      afterRead = () => (state.product.stock -= 1); // a checkout commits after the cancel read Product.stock
      return row;
    };
    await cancel();
    expect(state.product.stock).toBe(6); // 5 - 1 sold + 2 returned
  });
});

const form = (over: Partial<ProductInput> = {}): ProductInput => ({
  name: "Brake lever", slug: "brake-lever", sku: "BL-1", categoryId: "c1", brandId: "", price: 1000, compareAtPrice: null, stock: 5, lowStockThreshold: 2,
  shortDescription: "Short", description: "Long", specs: [], features: [], tags: [], isFeatured: false, isActive: true, images: [], compatibility: [], ...over,
});

describe("product form", () => {
  it("logs a deliberate stock edit on a simple product", async () => {
    await expect(updateProductAction("p1", form({ stock: 9 }))).resolves.toEqual({ ok: true });
    expect(state.product.stock).toBe(9);
    expect(state.logs).toEqual([expect.objectContaining({ change: 4, previousStock: 5, newStock: 9 })]);
  });

  it("ignores the form's stock field for a product with variants", async () => {
    state.variants = [v("a", 5)];
    await updateProductAction("p1", form({ stock: 99 }));
    expect(state.product.stock).toBe(5);
    expect(state.logs).toEqual([]);
  });

  // BUG (products.ts:152): the form always writes its own stock value, however old it is.
  it.fails("BUG: saving a description from a stale form keeps sales made meanwhile", async () => {
    const opened = form(); // opened while stock was 5
    state.product.stock = 2; // three units sold since
    await updateProductAction("p1", { ...opened, description: "Better description" });
    expect(state.product.stock).toBe(2);
  });
});

describe("variants editor", () => {
  const row = (x: V, over: object = {}) => ({ id: x.id, title: x.title, sku: "", options: {}, stock: x.stock, isActive: x.isActive, ...over });

  it("saves variant stock, logs each change and re-totals active variants", async () => {
    state.variants = [v("a", 2), v("b", 3)];
    const rows = [row(state.variants[0], { stock: 6 }), row(state.variants[1], { isActive: false })];
    await expect(saveVariantsAction({ productId: "p1", variants: rows })).resolves.toEqual({ ok: true, data: { ids: ["a", "b"] } });
    expect(state.product.stock).toBe(6);
    expect(state.logs).toEqual([expect.objectContaining({ change: 4, previousStock: 2, newStock: 6 })]);
  });

  it("refuses to remove an imported variant or to edit another product's variant", async () => {
    state.variants = [{ ...v("a", 2), sourceVariantId: "src-1" }];
    await expect(saveVariantsAction({ productId: "p1", variants: [] })).resolves.toMatchObject({ ok: false });
    await expect(saveVariantsAction({ productId: "p1", variants: [row(v("other", 1))] })).resolves.toMatchObject({ ok: false });
    expect(variantById("a")!.stock).toBe(2);
  });

  // BUG (products.ts:250-253): every variant row writes the stock the form was opened with.
  it.fails("BUG: renaming a variant from a stale form keeps sales made meanwhile", async () => {
    state.variants = [v("a", 5)];
    const opened = row(state.variants[0]);
    state.variants[0].stock = 2; // three units sold since
    await saveVariantsAction({ productId: "p1", variants: [{ ...opened, title: "Matte black" }] });
    expect(state.variants[0].stock).toBe(2);
  });
});
