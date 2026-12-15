// Which kind of order the checkout action places, and recording a payment in admin. Database, session and settings are mocked.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  demoMode: false,
  orders: [] as { id: string; isDemo: boolean; paymentStatus: string }[],
  placeOrder: vi.fn(async (...args: unknown[]) => ({ orderNumber: "OSA-1", isDemo: args[4] })),
  requireRole: vi.fn(async () => ({ id: "u1", role: "ADMIN" })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ clientIp: async () => "test", overLimit: () => false }));
vi.mock("@/lib/settings", () => ({ getStoreSettings: async () => ({ demoMode: h.demoMode, shippingFlatFee: 149, freeShippingThreshold: 4999 }) }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: h.requireRole }));
vi.mock("@/services/checkout", () => ({ CheckoutError: class extends Error {}, placeOrder: h.placeOrder, resolveCart: vi.fn(), mergeItems: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    order: {
      updateMany: async (q: { where: { id: string; isDemo: boolean }; data: { paymentStatus: string } }) => {
        const found = h.orders.filter((o) => o.id === q.where.id && o.isDemo === q.where.isDemo);
        found.forEach((o) => Object.assign(o, q.data));
        return { count: found.length };
      },
    },
  },
}));

import { updatePaymentStatusAction } from "@/actions/admin/orders";
import { placeOrderAction } from "@/actions/storefront";

const CUSTOMER = { name: "Test Rider", email: "rider@example.test", phone: "9876543210", line1: "1 Test Street", line2: "", city: "Pune", state: "Maharashtra", postalCode: "411001", notes: "" };
const ITEMS = [{ productId: "p1", variantId: null, quantity: 1 }];

beforeEach(() => {
  h.demoMode = false;
  h.placeOrder.mockClear();
  h.orders = [
    { id: "real", isDemo: false, paymentStatus: "UNPAID" },
    { id: "demo", isDemo: true, paymentStatus: "DEMO_UNPAID" },
  ];
});

describe("placeOrderAction", () => {
  it("places the kind of order the store is set to", async () => {
    expect(await placeOrderAction(CUSTOMER, ITEMS, false)).toMatchObject({ ok: true, data: { isDemo: false } });
    h.demoMode = true;
    expect(await placeOrderAction(CUSTOMER, ITEMS, true)).toMatchObject({ ok: true, data: { isDemo: true } });
  });

  it("places nothing when the customer's page showed the other kind, or did not say", async () => {
    for (const shown of [true, undefined, "false"]) expect((await placeOrderAction(CUSTOMER, ITEMS, shown)).ok).toBe(false);
    h.demoMode = true;
    expect((await placeOrderAction(CUSTOMER, ITEMS, false)).ok).toBe(false);
    expect(h.placeOrder).not.toHaveBeenCalled();
  });
});

describe("updatePaymentStatusAction", () => {
  it("records a payment on a real order", async () => {
    expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "PAID" })).toEqual({ ok: true });
    expect(h.orders[0].paymentStatus).toBe("PAID");
  });

  it("refuses demo orders and unknown values", async () => {
    expect((await updatePaymentStatusAction({ orderId: "demo", paymentStatus: "PAID" })).ok).toBe(false);
    expect((await updatePaymentStatusAction({ orderId: "real", paymentStatus: "DEMO_UNPAID" })).ok).toBe(false);
    expect(h.orders.map((o) => o.paymentStatus)).toEqual(["UNPAID", "DEMO_UNPAID"]);
  });

  it("needs a signed-in admin or staff member", async () => {
    h.requireRole.mockRejectedValueOnce(new Error("redirect"));
    await expect(updatePaymentStatusAction({ orderId: "real", paymentStatus: "PAID" })).rejects.toThrow();
    expect(h.orders[0].paymentStatus).toBe("UNPAID");
  });
});