// Regression net for the admin stock paths (adjust, order cancel, product form, variants editor). The database, session
// guard and Next cache are mocked.
import { beforeEach, describe, expect, it, vi } from "vitest";

type V = { id: string; title: string; stock: number; isActive: boolean; sourceVariantId: string | null };
type Item = { productId: string | null; variantId: string | null; quantity: number; suppliedToOrder?: boolean };
type StockWrite = number | { increment: number } | undefined;

const h = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  requirePermission: vi.fn(async () => ({ id: "admin1", role: "ADMIN" })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("@/lib/auth/guards", () => ({ requirePermission: h.requirePermission, recentlyAuthenticated: async () => true }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}), reportError: vi.fn(async () => "Something went wrong."), errorLabel: () => "error" }));
vi.mock("@/lib/rate-limit", () => ({ hitLimit: async () => ({ limited: false, count: 1, retryAfterSec: 1 }), limitKey: (...p: string[]) => p.join(":"), overLimit: async () => false, clientIp: async () => "ip" }));

import { adjustStockAction } from "@/actions/admin/inventory";
import { updateOrderStatusAction } from "@/actions/admin/orders";
import { saveVariantsAction, updateProductAction } from "@/actions/admin/products";
import type { ProductInput } from "@/validations/admin";

const state = { product: { id: "p1", stock: 0 } as { id: string; stock: number; description?: string; salesCount?: number; status?: string }, variants: [] as V[], order: { id: "o1", orderNumber: "OSA-1", status: "CONFIRMED", items: [] as Item[] }, logs: [] as Record<string, unknown>[] };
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
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const before = structuredClone(state);
      try {
        return await fn(db);
      } catch (e) {
        Object.assign(state, before); // rolled back
        throw e;
      }
    },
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
        // what the product form below was loaded with
        const stored = { name: "Brake lever", slug: "brake-lever", sku: "BL-1", categoryId: "c1", brandId: null, price: 1000, compareAtPrice: null, lowStockThreshold: 2, shortDescription: "Short", description: "Long", specs: [], features: [], tags: [], isFeatured: false, isActive: true, images: [] };
        const snapshot = structuredClone({ ...stored, ...state.product, powertronicListing: null, compatibility: [], variants: state.variants, _count: { variants: state.variants.length } });
        await interleave();
        return snapshot;
      },
      findFirst: async () => null,
      // only the best-seller counter is written this way (when an order is cancelled or returned)
      updateMany: async (q: { where: { salesCount: { gte: number } }; data: { salesCount: { decrement: number } } }) => {
        const ok = (state.product.salesCount ?? 0) >= q.where.salesCount.gte;
        if (ok) state.product.salesCount = (state.product.salesCount ?? 0) - q.data.salesCount.decrement;
        return { count: ok ? 1 : 0 };
      },
      update: async (q: { data: { stock?: StockWrite; description?: string; status?: string } }) => {
        await interleave();
        if (q.data.description !== undefined) state.product.description = q.data.description;
        if (q.data.status !== undefined) state.product.status = q.data.status;
        applyStock(state.product, q.data.stock);
        return structuredClone({ ...state.product, _count: { variants: state.variants.length } });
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
        return structuredClone(v);
      },
    },
    productImage: { deleteMany: none, findMany: none },
    sourceProduct: { updateMany: async () => ({ count: 0 }) },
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

  it("returns nothing for a line that was supplied to order, and still returns the others", async () => {
    state.order.items = [{ productId: "p1", variantId: null, quantity: 2, suppliedToOrder: true }];
    expect(await cancel()).toEqual({ ok: true });
    expect(state.order.status).toBe("CANCELLED");
    expect(state.product.stock).toBe(5);
    expect(state.logs).toEqual([]);

    state.order = { ...state.order, status: "CONFIRMED", items: [{ productId: "p1", variantId: null, quantity: 2, suppliedToOrder: true }, { productId: "p1", variantId: null, quantity: 1, suppliedToOrder: false }] };
    await cancel();
    expect(state.product.stock).toBe(6);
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

  it("two simultaneous cancels return the stock only once", async () => {
    afterRead = cancel; // a second click commits after the first request has read status CONFIRMED
    await expect(cancel()).resolves.toEqual({ ok: true });
    expect(state.product.stock).toBe(7);
    expect(state.logs).toHaveLength(1);
  });

  it("a cancel that loses to another status change says so and returns no stock", async () => {
    afterRead = () => updateOrderStatusAction({ orderId: "o1", status: "SHIPPED" });
    await expect(cancel()).resolves.toMatchObject({ ok: false, error: expect.stringContaining("changed by someone else") });
    expect(state.order.status).toBe("SHIPPED");
    expect(state.product.stock).toBe(5);
    expect(state.logs).toEqual([]);
  });

  it("a status change that loses to a cancel does not reopen the order", async () => {
    afterRead = cancel;
    await expect(updateOrderStatusAction({ orderId: "o1", status: "SHIPPED" })).resolves.toMatchObject({ ok: false });
    expect(state.order.status).toBe("CANCELLED");
    expect(state.product.stock).toBe(7);
  });

  it("takes the cancelled sale off the best-seller count, never below zero", async () => {
    state.product.salesCount = 3;
    await cancel();
    expect(state.product.salesCount).toBe(1);
    state.order = { ...state.order, status: "CONFIRMED", items: [{ productId: "p1", variantId: null, quantity: 5 }] };
    await cancel();
    expect(state.product.salesCount).toBe(1); // 1 - 5 would go negative: left alone
  });

  it("a shipped or delivered order cannot be cancelled, and nothing goes back into stock", async () => {
    for (const status of ["SHIPPED", "DELIVERED"]) {
      state.order.status = status;
      await expect(cancel()).resolves.toMatchObject({ ok: false, error: expect.stringContaining("can no longer be cancelled") });
      expect(state.order.status).toBe(status);
      expect(state.product.stock).toBe(5);
    }
    // nor by stepping back first: a shipped order cannot go back to processing
    state.order.status = "SHIPPED";
    await expect(updateOrderStatusAction({ orderId: "o1", status: "PROCESSING" })).resolves.toMatchObject({ ok: false });
    expect(state.logs).toEqual([]);
  });

  it("a returned order puts its stock back once, logged as a return, and is then closed", async () => {
    state.order.status = "DELIVERED";
    await expect(updateOrderStatusAction({ orderId: "o1", status: "RETURNED" })).resolves.toEqual({ ok: true });
    expect(state.product.stock).toBe(7);
    expect(state.logs).toEqual([expect.objectContaining({ change: 2, reason: "RETURN", note: "Order OSA-1 returned" })]);
    await expect(updateOrderStatusAction({ orderId: "o1", status: "SHIPPED" })).resolves.toMatchObject({ ok: false, error: expect.stringContaining("cannot be reopened") });
    expect(state.product.stock).toBe(7);
  });

  it("an order that has not shipped cannot be marked returned", async () => {
    await expect(updateOrderStatusAction({ orderId: "o1", status: "RETURNED" })).resolves.toMatchObject({ ok: false });
    expect(state.product.stock).toBe(5);
  });

  it("a sale during a cancel is not lost", async () => {
    const order = (h.db.order as { findUnique: () => Promise<unknown> }).findUnique;
    (h.db.order as { findUnique: () => Promise<unknown> }).findUnique = async () => {
      const row = await order();
      afterRead = () => (state.product.stock -= 1); // a checkout commits after the cancel read Product.stock
      return row;
    };
    await cancel();
    expect(state.product.stock).toBe(6); // 5 - 1 sold + 2 returned
    expect(state.logs).toEqual([expect.objectContaining({ change: 2, previousStock: 4, newStock: 6 })]);
  });
});

const form = (over: Partial<ProductInput> = {}): ProductInput => ({
  name: "Brake lever", slug: "brake-lever", sku: "BL-1", categoryId: "c1", brandId: "", price: 1000, compareAtPrice: null, stock: 5, lowStockThreshold: 2,
  shortDescription: "Short", description: "Long", specs: [], features: [], tags: [], isFeatured: false, isActive: true, images: [], compatibility: [], ...over,
});

describe("product form", () => {
  it("logs a deliberate stock edit on a simple product", async () => {
    await expect(updateProductAction("p1", form({ stock: 9 }), 5)).resolves.toEqual({ ok: true });
    expect(state.product.stock).toBe(9);
    expect(state.logs).toEqual([expect.objectContaining({ change: 4, previousStock: 5, newStock: 9 })]);
  });

  it("ignores the form's stock field for a product with variants", async () => {
    state.variants = [v("a", 5)];
    await updateProductAction("p1", form({ stock: 99 }), 5);
    expect(state.product.stock).toBe(5);
    expect(state.logs).toEqual([]);
  });

  it("saving a description from a stale form keeps sales made meanwhile", async () => {
    const opened = form(); // opened while stock was 5
    state.product.stock = 2; // three units sold since
    await expect(updateProductAction("p1", { ...opened, description: "Better description" }, 5)).resolves.toEqual({ ok: true });
    expect(state.product).toMatchObject({ stock: 2, description: "Better description" });
    expect(state.logs).toEqual([]);
  });

  it("refuses a stock edit from a stale form, names the current stock and saves nothing", async () => {
    state.product.stock = 2;
    const edited = form({ stock: 9, description: "Better description" });
    await expect(updateProductAction("p1", edited, 5)).resolves.toEqual({
      ok: false,
      error: expect.stringContaining("stock changed to 2 while this form was open"),
      fieldErrors: { stock: [expect.stringContaining("Stock is now 2")] },
      stockNow: { p1: 2 },
    });
    expect(state.product).toEqual({ id: "p1", stock: 2 });
    expect(state.logs).toEqual([]);

    // the form now compares with the stock it was told about, so a second save is a deliberate one
    await expect(updateProductAction("p1", edited, 2)).resolves.toEqual({ ok: true });
    expect(state.product.stock).toBe(9);
    expect(state.logs).toEqual([expect.objectContaining({ change: 7, previousStock: 2, newStock: 9 })]);
  });

  it("notices a sale that commits while the save is already running", async () => {
    afterRead = () => (state.product.stock -= 1); // after the action's first read
    await expect(updateProductAction("p1", form({ stock: 9 }), 5)).resolves.toMatchObject({ ok: false, stockNow: { p1: 4 } });
  });

  it("accepts a stale form whose edited stock already matches", async () => {
    state.product.stock = 2;
    await expect(updateProductAction("p1", form({ stock: 2 }), 5)).resolves.toEqual({ ok: true });
    expect(state.logs).toEqual([]);
  });

  it("sends a published product back to draft when an edit leaves it failing the publish rules", async () => {
    state.product.status = "PUBLISHED"; // and it has no uploaded photo
    await expect(updateProductAction("p1", form({ description: "Better description" }), 5)).resolves.toEqual({ ok: true });
    expect(state.product.status).toBe("DRAFT");
  });

  it("a stock-only edit does not re-check the publish rules", async () => {
    state.product.status = "PUBLISHED";
    await expect(updateProductAction("p1", form({ stock: 9 }), 5)).resolves.toEqual({ ok: true });
    expect(state.product.status).toBe("PUBLISHED");
  });

  it("does not overwrite different stock when the form's loaded value is missing", async () => {
    await expect(updateProductAction("p1", form({ stock: 9 }), undefined as unknown as number)).resolves.toMatchObject({ ok: false, stockNow: { p1: 5 } });
    expect(state.product.stock).toBe(5);
  });
});

describe("variants editor", () => {
  const row = (x: V, over: object = {}) => ({ id: x.id, title: x.title, sku: "", options: {}, stock: x.stock, openedStock: x.stock, isActive: x.isActive, ...over });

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

  it("renaming a variant from a stale form keeps sales made meanwhile", async () => {
    state.variants = [v("a", 5)];
    const opened = row(state.variants[0]);
    state.variants[0].stock = 2; // three units sold since
    await expect(saveVariantsAction({ productId: "p1", variants: [{ ...opened, title: "Matte black" }] })).resolves.toMatchObject({ ok: true });
    expect(state.variants[0]).toMatchObject({ stock: 2, title: "Matte black" });
    expect(state.product.stock).toBe(2);
    expect(state.logs).toEqual([]);
  });

  it("refuses a variant stock edit from a stale form, names the variant and saves nothing", async () => {
    state.variants = [v("a", 5), v("b", 3)];
    const rows = [row(state.variants[0], { stock: 9 }), row(state.variants[1], { stock: 4 })];
    state.variants[0].stock = 2;
    await expect(saveVariantsAction({ productId: "p1", variants: rows })).resolves.toEqual({ ok: false, error: expect.stringContaining("(now A: 2)"), fieldErrors: undefined, stockNow: { a: 2 } });
    expect(state.variants.map((x) => x.stock)).toEqual([2, 3]);
    expect(state.logs).toEqual([]);
    await expect(saveVariantsAction({ productId: "p1", variants: [{ ...rows[0], openedStock: 2 }, rows[1]] })).resolves.toMatchObject({ ok: true });
    expect(state.variants.map((x) => x.stock)).toEqual([9, 4]);
    expect(state.product.stock).toBe(13);
  });
});
