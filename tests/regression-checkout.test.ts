// Regression net for cart re-pricing and checkout. Stateful fake client: no database, no network.
import { describe, expect, it } from "vitest";
import { CheckoutError, MAX_OPEN_UNPAID, mergeItems, normalisePhone, placeOrder, resolveCart, type CartInputItem } from "@/services/checkout";
import { publicImageWhere, publicProductWhere, purchasableVariantWhere } from "@/services/visibility";
import { cartItemsSchema, type CheckoutInput } from "@/validations/storefront";

type Variant = { id: string; title: string; sku: string | null; price: number; stock: number; isActive: boolean };
type Product = { id: string; name: string; sku: string; price: number; stock: number; salesCount: number; visible: boolean; image: string | null; variants: Variant[]; powertronicListing: Listing | null };
type Listing = { id: string; modelName: string; variant: string | null; yearLabel: string; status: string; manufacturer: { name: string } };
type StockData = { stock?: { decrement: number }; salesCount?: { increment: number } };

const product = (over: Partial<Product> = {}): Product => ({ id: "p1", name: "Brake lever", sku: "BL-1", price: 1000, stock: 5, salesCount: 0, visible: true, image: "/uploads/a.jpg", variants: [], powertronicListing: null, ...over });
const variant = (over: Partial<Variant> = {}): Variant => ({ id: "v1", title: "Black", sku: "BL-1-B", price: 1200, stock: 3, isActive: true, ...over });

/** In-memory shop. `visible` stands for "matches publicProductWhere"; the filter itself is asserted separately. */
function shop(seed: Product[]) {
  const state = { products: structuredClone(seed), orders: [] as Record<string, unknown>[], logs: [] as Record<string, unknown>[], upserts: [] as Record<string, unknown>[] };
  const queries: Record<string, unknown>[] = [];
  /** runs just before the stock decrement, to simulate another customer getting there first */
  const hooks: { beforeDecrement?: () => void } = {};
  const allVariants = () => state.products.flatMap((p) => p.variants);

  let seq = 0;
  const tx = {
    $queryRaw: async () => [{ n: BigInt(++seq) }], // the order-number sequence
    product: {
      findMany: async (q: { where: { id: { in: string[] } } }) => {
        queries.push(q);
        return state.products
          .filter((p) => p.visible && q.where.id.in.includes(p.id))
          .map((p) => ({
            category: { slug: "helmets", parent: null },
            compatibility: [],
            ...p,
            images: p.image ? [{ url: p.image }] : [],
            variants: p.variants.filter((v) => v.isActive && v.price > 0),
          }));
      },
      updateMany: async (q: { where: { id: string; stock: { gte: number } }; data: StockData }) => {
        hooks.beforeDecrement?.();
        const p = state.products.find((x) => x.id === q.where.id && x.stock >= q.where.stock.gte);
        if (!p) return { count: 0 };
        p.stock -= q.data.stock?.decrement ?? 0;
        p.salesCount += q.data.salesCount?.increment ?? 0;
        return { count: 1 };
      },
      update: async (q: { where: { id: string }; data: StockData }) => {
        const p = state.products.find((x) => x.id === q.where.id)!;
        p.stock -= q.data.stock?.decrement ?? 0;
        p.salesCount += q.data.salesCount?.increment ?? 0;
      },
      findUniqueOrThrow: async (q: { where: { id: string } }) => ({ stock: state.products.find((x) => x.id === q.where.id)!.stock }),
    },
    productVariant: {
      updateMany: async (q: { where: { id: string; stock: { gte: number } }; data: StockData }) => {
        hooks.beforeDecrement?.();
        const v = allVariants().find((x) => x.id === q.where.id && x.stock >= q.where.stock.gte);
        if (!v) return { count: 0 };
        v.stock -= q.data.stock?.decrement ?? 0;
        return { count: 1 };
      },
      findUniqueOrThrow: async (q: { where: { id: string } }) => ({ stock: allVariants().find((x) => x.id === q.where.id)!.stock }),
    },
    customer: { upsert: async (q: Record<string, unknown>) => (state.upserts.push(q), { id: "c1" }) },
    address: { findFirst: async () => ({ id: "a1" }) },
    order: {
      // open unpaid real orders of this email or phone (status is PENDING unless a test set it)
      findMany: async (q: { where: { OR: [{ shipEmail: string }, { shipPhone: { endsWith: string } }] } }) =>
        state.orders.filter(
          (o) =>
            !o.isDemo && o.paymentStatus === "UNPAID" && !["CANCELLED", "RETURNED", "DELIVERED"].includes((o.status as string) ?? "PENDING") &&
            (o.shipEmail === q.where.OR[0].shipEmail || String(o.shipPhone).endsWith(q.where.OR[1].shipPhone.endsWith)),
        ),
      create: async (q: { data: Record<string, unknown> }) => {
        state.orders.push(q.data);
        return { id: "o1", orderNumber: q.data.orderNumber };
      },
    },
    inventoryLog: {
      create: async (q: { data: Record<string, unknown> }) => {
        state.logs.push(q.data);
      },
    },
  };
  // a transaction: any throw restores the state, as Postgres would
  const client = {
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
      const before = structuredClone({ products: state.products, orders: state.orders, logs: state.logs, upserts: state.upserts });
      try {
        return await fn(tx);
      } catch (e) {
        Object.assign(state, before);
        throw e;
      }
    },
  };
  return {
    state,
    queries,
    hooks,
    resolve: (items: CartInputItem[]) => resolveCart(tx as unknown as Parameters<typeof resolveCart>[0], items),
    order: (items: CartInputItem[], shipping = { shippingFlatFee: 99, freeShippingThreshold: 5000 }, isDemo = true, customer = CUSTOMER) =>
      placeOrder(client as unknown as Parameters<typeof placeOrder>[0], customer, items, shipping, isDemo),
  };
}

const CUSTOMER: CheckoutInput = { name: "Test Rider", email: "rider@example.test", phone: "9876543210", line1: "1 Test Street", line2: "", city: "Pune", state: "Maharashtra", postalCode: "411001", notes: "", policyAccepted: true as const, fitmentConfirmed: false };

describe("resolveCart", () => {
  it("loads only public products, purchasable variants and uploaded images", async () => {
    const s = shop([product()]);
    await s.resolve([{ productId: "p1", quantity: 1 }]);
    const q = s.queries[0] as { where: object; include: { images: { where: unknown }; variants: { where: unknown } } };
    expect(q.where).toMatchObject(publicProductWhere);
    expect(q.include.images.where).toEqual(publicImageWhere);
    expect(q.include.variants.where).toEqual(purchasableVariantWhere);
  });

  it("marks hidden products and unknown ids unavailable with no price", async () => {
    const s = shop([product({ visible: false })]);
    for (const line of await s.resolve([{ productId: "p1", quantity: 1 }, { productId: "nope", quantity: 1 }])) {
      expect(line).toMatchObject({ available: false, unitPrice: 0, stock: 0 });
    }
  });

  it("uses the variant's own price, SKU and stock", async () => {
    const s = shop([product({ variants: [variant()] })]);
    const [line] = await s.resolve([{ productId: "p1", variantId: "v1", quantity: 1 }]);
    expect(line).toMatchObject({ available: true, unitPrice: 1200, sku: "BL-1-B", stock: 3, variantTitle: "Black" });
  });

  it("refuses a variant product without a choice, and an inactive or unpriced variant", async () => {
    const s = shop([product({ variants: [variant(), variant({ id: "off", isActive: false }), variant({ id: "free", price: 0 })] })]);
    const lines = await s.resolve([
      { productId: "p1", quantity: 1 },
      { productId: "p1", variantId: "off", quantity: 1 },
      { productId: "p1", variantId: "free", quantity: 1 },
    ]);
    expect(lines.map((l) => l.available)).toEqual([false, false, false]);
  });
});

describe("cart input", () => {
  it("merges the same product + variant and caps a line at 10", () => {
    expect(
      mergeItems([
        { productId: "p1", variantId: "v1", quantity: 6 },
        { productId: "p1", variantId: "v1", quantity: 6 },
        { productId: "p1", quantity: 1 },
        { productId: "p1", variantId: "", quantity: 2 },
      ]),
    ).toEqual([
      { productId: "p1", variantId: "v1", quantity: 10 },
      { productId: "p1", variantId: null, quantity: 3 },
    ]);
  });

  it("drops client prices and rejects zero, negative and fractional quantities", () => {
    expect(cartItemsSchema.parse([{ productId: "p1", quantity: 1, price: 1, unitPrice: 1 }])).toEqual([{ productId: "p1", quantity: 1 }]);
    for (const quantity of [0, -1, 1.5, 11]) expect(cartItemsSchema.safeParse([{ productId: "p1", quantity }]).success).toBe(false);
  });
});

describe("placeOrder", () => {
  it("charges the database price and records it on the order line", async () => {
    const s = shop([product()]);
    const tampered = [{ productId: "p1", quantity: 2, unitPrice: 1, price: 1 }];
    await expect(s.order(tampered)).resolves.toMatchObject({ subtotal: 2000, shippingFee: 99, total: 2099, itemCount: 2 });
    expect(s.state.orders[0]).toMatchObject({ isDemo: true, items: { create: [{ unitPrice: 1000, lineTotal: 2000, quantity: 2 }] } });
  });

  it("gives free shipping at the threshold, not below it", async () => {
    const rule = { shippingFlatFee: 99, freeShippingThreshold: 2000 };
    await expect(shop([product()]).order([{ productId: "p1", quantity: 2 }], rule)).resolves.toMatchObject({ shippingFee: 0 });
    await expect(shop([product()]).order([{ productId: "p1", quantity: 1 }], rule)).resolves.toMatchObject({ shippingFee: 99 });
  });

  it("takes product-level stock and logs the sale", async () => {
    const s = shop([product()]);
    await s.order([{ productId: "p1", quantity: 2 }]);
    expect(s.state.products[0]).toMatchObject({ stock: 3, salesCount: 2 });
    expect(s.state.logs).toEqual([expect.objectContaining({ change: -2, previousStock: 5, newStock: 3, reason: "SALE" })]);
  });

  it("takes variant stock and keeps the product total in step", async () => {
    const s = shop([product({ stock: 7, variants: [variant(), variant({ id: "v2", stock: 4 })] })]);
    await s.order([{ productId: "p1", variantId: "v1", quantity: 2 }]);
    const [p] = s.state.products;
    expect(p.variants.map((v) => v.stock)).toEqual([1, 4]);
    expect(p.stock).toBe(5);
    expect(s.state.logs[0]).toMatchObject({ change: -2, previousStock: 3, newStock: 1 });
  });

  it("refuses more than is in stock and writes nothing", async () => {
    const s = shop([product({ stock: 1 })]);
    await expect(s.order([{ productId: "p1", quantity: 2 }])).rejects.toThrow("Only 1");
    expect(s.state).toMatchObject({ orders: [], logs: [], products: [{ stock: 1 }] });
  });

  it("rolls the whole order back when another customer takes the last unit first", async () => {
    const s = shop([product({ stock: 2 }), product({ id: "p2", stock: 1 })]);
    let call = 0;
    s.hooks.beforeDecrement = () => {
      if (++call === 2) s.state.products[1].stock = 0;
    };
    await expect(s.order([{ productId: "p1", quantity: 1 }, { productId: "p2", quantity: 1 }])).rejects.toBeInstanceOf(CheckoutError);
    expect(s.state.products[0].stock).toBe(2);
    expect(s.state.orders).toEqual([]);
  });

  it("rejects the order when any line is hidden", async () => {
    const s = shop([product(), product({ id: "p2", visible: false })]);
    await expect(s.order([{ productId: "p1", quantity: 1 }, { productId: "p2", quantity: 1 }])).rejects.toBeInstanceOf(CheckoutError);
    expect(s.state.products[0].stock).toBe(5);
  });
});

describe("demo and real orders", () => {
  it("marks a demo order as a demo", async () => {
    const s = shop([product()]);
    expect((await s.order([{ productId: "p1", quantity: 1 }])).isDemo).toBe(true);
    expect(s.state.orders[0]).toMatchObject({ isDemo: true, paymentStatus: "DEMO_UNPAID", paymentMethod: "DEMO" });
    expect(s.state.logs[0].note).toMatch(/^Demo order OSA-/);
  });

  it("saves a real order as unpaid, with the same stock and price rules", async () => {
    const s = shop([product()]);
    expect((await s.order([{ productId: "p1", quantity: 2 }], undefined, false)).isDemo).toBe(false);
    expect(s.state.orders[0]).toMatchObject({ isDemo: false, paymentStatus: "UNPAID", paymentMethod: "OFFLINE", subtotal: 2000 });
    expect(s.state.logs[0].note).toMatch(/^Order OSA-/);
    expect(s.state.products[0].stock).toBe(3);
    await expect(s.order([{ productId: "p1", quantity: 4 }], undefined, false)).rejects.toThrow("Only 3");
  });
});

describe("contact details from an anonymous checkout", () => {
  it("never overwrites the name or phone of an existing customer; the order keeps what was typed", async () => {
    const s = shop([product()]);
    await s.order([{ productId: "p1", quantity: 1 }], undefined, false, { ...CUSTOMER, name: "Someone Else", phone: "+91 91234 56789" });
    expect(s.state.upserts[0]).toMatchObject({ where: { email: CUSTOMER.email }, update: {}, create: { name: "Someone Else" } });
    expect(s.state.orders[0]).toMatchObject({ shipName: "Someone Else", shipPhone: "+91 91234 56789" });
  });

  it(`caps open unpaid real orders at ${MAX_OPEN_UNPAID} per email and per phone, however the phone is typed`, async () => {
    const s = shop([product({ stock: 50 })]);
    for (let i = 0; i < MAX_OPEN_UNPAID; i++) await s.order([{ productId: "p1", quantity: 1 }], undefined, false);
    await expect(s.order([{ productId: "p1", quantity: 1 }], undefined, false)).rejects.toThrow("waiting for payment");
    await expect(s.order([{ productId: "p1", quantity: 1 }], undefined, false, { ...CUSTOMER, email: "other@example.test", phone: "+91 98765-43210" })).rejects.toThrow(CheckoutError);
    expect(s.state.orders).toHaveLength(MAX_OPEN_UNPAID);
    // demo orders are never capped, and a paid or cancelled order no longer counts
    await expect(s.order([{ productId: "p1", quantity: 1 }])).resolves.toMatchObject({ isDemo: true });
    s.state.orders[0].paymentStatus = "PAID";
    await expect(s.order([{ productId: "p1", quantity: 1 }], undefined, false)).resolves.toMatchObject({ isDemo: false });
  });

  it("reads a phone number the same way however it was typed", () => {
    for (const p of ["9876543210", "+91 98765 43210", "+91-98765-43210", "919876543210"]) expect(normalisePhone(p)).toBe("9876543210");
  });
});

describe("supplied-to-order listings", () => {
  const fit: Listing = { id: "f1", modelName: "Duke 390", variant: null, yearLabel: "2017â€“2019", status: "OFFICIALLY_VERIFIED", manufacturer: { name: "KTM" } };
  const listing = (over: Partial<Product> = {}) => product({ stock: 0, price: 13490, sku: "RD-PT-KTM-1", powertronicListing: fit, ...over });
  const confirmed = { ...CUSTOMER, fitmentConfirmed: true };

  it("can be ordered without stock: no deduction, no inventory movement, line is marked", async () => {
    const s = shop([listing()]);
    const placed = await s.order([{ productId: "p1", quantity: 2 }], undefined, true, confirmed);
    expect(placed.subtotal).toBe(26980);
    expect(s.state.products[0]).toMatchObject({ stock: 0, salesCount: 2 });
    expect(s.state.logs).toEqual([]);
    expect(s.state.orders[0]).toMatchObject({ items: { create: [{ productId: "p1", quantity: 2, unitPrice: 13490, suppliedToOrder: true }] } });
  });

  it("sells from stock when stock was entered, and then not beyond it", async () => {
    const s = shop([listing({ stock: 2 })]);
    await expect(s.order([{ productId: "p1", quantity: 3 }], undefined, true, confirmed)).rejects.toThrow("Only 2");
    await s.order([{ productId: "p1", quantity: 2 }], undefined, true, confirmed);
    expect(s.state.products[0].stock).toBe(0);
    expect(s.state.logs).toHaveLength(1);
    expect(s.state.orders[0]).toMatchObject({ items: { create: [{ suppliedToOrder: false }] } });
  });

  it("is still refused when the listing is not published", async () => {
    const s = shop([listing({ visible: false })]);
    await expect(s.order([{ productId: "p1", quantity: 1 }])).rejects.toThrow(CheckoutError);
  });

  it("keeps refusing every other product without stock, also next to a listing", async () => {
    const s = shop([listing(), product({ id: "p2", stock: 0 })]);
    await expect(s.order([{ productId: "p1", quantity: 1 }, { productId: "p2", quantity: 1 }], undefined, true, confirmed)).rejects.toThrow("out of stock");
    expect(s.state.orders).toEqual([]);
    expect(s.state.products[0].salesCount).toBe(0);
  });
});

describe("policy acknowledgement and compatibility confirmation", () => {
  const fit: Listing = { id: "f1", modelName: "Duke 390", variant: null, yearLabel: "2017â€“2019", status: "NEEDS_VERIFICATION", manufacturer: { name: "KTM" } };

  it("records the policy version and time on every order", async () => {
    const s = shop([product()]);
    await s.order([{ productId: "p1", quantity: 1 }]);
    expect(s.state.orders[0]).toMatchObject({ policyVersion: expect.any(String), fitmentConfirmedAt: null });
    expect(s.state.orders[0].policyAcceptedAt).toBeInstanceOf(Date);
  });

  it("refuses an order without the acknowledgement, even when called directly", async () => {
    const s = shop([product()]);
    await expect(s.order([{ productId: "p1", quantity: 1 }], undefined, true, { ...CUSTOMER, policyAccepted: false as unknown as true })).rejects.toThrow("No Returns");
    expect(s.state.orders).toEqual([]);
  });

  it("needs the compatibility confirmation for a motorcycle-specific listing and records it", async () => {
    const s = shop([product({ stock: 0, price: 13490, sku: "RD-FX-1", powertronicListing: fit })]);
    await expect(s.order([{ productId: "p1", quantity: 1 }])).rejects.toThrow("match your motorcycle");
    await s.order([{ productId: "p1", quantity: 1 }], undefined, true, { ...CUSTOMER, fitmentConfirmed: true });
    expect(s.state.orders[0].fitmentConfirmedAt).toBeInstanceOf(Date);
  });

  it("needs it for electrical parts too, but not for universal parts", async () => {
    const s = shop([product({ id: "p1", sku: "RD-PT-MAP-SWITCH" }), product({ id: "p2", sku: "HELMET-1" })]);
    await expect(s.order([{ productId: "p1", quantity: 1 }])).rejects.toThrow("match your motorcycle");
    await expect(s.order([{ productId: "p2", quantity: 1 }])).resolves.toMatchObject({ itemCount: 1 });
  });

  it("reports an unverified listing as unverified, never as compatible", async () => {
    const s = shop([product({ powertronicListing: fit })]);
    const [line] = await s.resolve([{ productId: "p1", quantity: 1 }]);
    expect(line.fitment).toEqual({ kind: "listing", motorcycle: "KTM Duke 390 (2017â€“2019)", verified: false });
    expect(line.electrical).toBe(true);
  });
});
