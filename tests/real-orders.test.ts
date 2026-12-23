// Which kind of order the checkout action places, and recording a payment in admin. Database, session and settings are mocked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  demoMode: false,
  orders: [] as { id: string; orderNumber: string; isDemo: boolean; status: string; paymentStatus: string }[],
  recent: true,
  placeOrder: vi.fn(async (...args: unknown[]) => ({ orderNumber: "OSA-1", isDemo: args[4] })),
  sendOrderEmails: vi.fn(async () => {}),
  requirePermission: vi.fn(async (permission: string) => ({ id: "u1", role: permission && "ADMIN" })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ clientIp: async () => "test", overLimit: async () => false }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}), reportError: vi.fn(async () => "Something went wrong.") }));
vi.mock("@/lib/settings", () => ({ getStoreSettings: async () => ({ demoMode: h.demoMode, shippingFlatFee: 149, freeShippingThreshold: 4999 }) }));
vi.mock("@/lib/auth/guards", () => ({ requirePermission: h.requirePermission, recentlyAuthenticated: async () => h.recent }));
vi.mock("@/services/checkout", () => ({ CheckoutError: class extends Error {}, placeOrder: h.placeOrder, resolveCart: vi.fn(), mergeItems: vi.fn(), normalisePhone: (p: string) => p }));
vi.mock("@/services/order-emails", () => ({ sendOrderEmails: h.sendOrderEmails }));
vi.mock("@/lib/db", () => {
  const db = {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    order: {
      findUnique: async (q: { where: { id: string } }) => structuredClone(h.orders.find((o) => o.id === q.where.id) ?? null),
      updateMany: async (q: { where: { id: string; isDemo: boolean; paymentStatus: string }; data: { paymentStatus: string } }) => {
        const found = h.orders.filter((o) => o.id === q.where.id && o.isDemo === q.where.isDemo && o.paymentStatus === q.where.paymentStatus);
        found.forEach((o) => Object.assign(o, q.data));
        return { count: found.length };
      },
    },
  };
  return { db };
});

import { updatePaymentStatusAction } from "@/actions/admin/orders";
import { placeOrderAction } from "@/actions/storefront";

const CUSTOMER = { name: "Test Rider", email: "rider@example.test", phone: "9876543210", line1: "1 Test Street", line2: "", city: "Pune", state: "Maharashtra", postalCode: "411001", notes: "", policyAccepted: true as const, fitmentConfirmed: false };
const ITEMS = [{ productId: "p1", variantId: null, quantity: 1 }];

beforeEach(() => {
  h.demoMode = false;
  h.recent = true;
  h.placeOrder.mockClear();
  h.sendOrderEmails.mockClear();
  h.requirePermission.mockClear();
  h.orders = [
    { id: "real", orderNumber: "OSA-1", isDemo: false, status: "CONFIRMED", paymentStatus: "UNPAID" },
    { id: "demo", orderNumber: "OSA-2", isDemo: true, status: "CONFIRMED", paymentStatus: "DEMO_UNPAID" },
  ];
});

afterEach(() => vi.unstubAllEnvs());

describe("placeOrderAction", () => {
  it("emails about real orders only, and promises the customer an email only when one can be sent", async () => {
    const placed = async (demo: boolean) => {
      h.demoMode = demo;
      const r = await placeOrderAction(CUSTOMER, ITEMS, demo);
      return r.ok && r.data.confirmationEmail;
    };
    expect(await placed(false)).toBe(false); // email not set up
    expect(h.sendOrderEmails).toHaveBeenCalledExactlyOnceWith("OSA-1");
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("EMAIL_FROM", "Onespot <onboarding@resend.dev>");
    expect(await placed(false)).toBe(false); // the shared sender cannot reach customers
    vi.stubEnv("EMAIL_FROM", "Onespot <orders@shop.example>");
    expect(await placed(false)).toBe(true);
    h.sendOrderEmails.mockClear();
    expect(await placed(true)).toBe(false);
    expect(h.sendOrderEmails).not.toHaveBeenCalled();
  });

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

  it("refunds only a paid order, with payments.refund and a fresh confirmation", async () => {
    expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "REFUNDED" })).toMatchObject({ ok: false, error: "Only a paid order can be refunded." });
    expect(h.requirePermission).toHaveBeenLastCalledWith("payments.refund");
    await updatePaymentStatusAction({ orderId: "real", paymentStatus: "PAID" });
    expect(h.requirePermission).toHaveBeenLastCalledWith("payments.record");
    h.recent = false;
    expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "REFUNDED" })).toMatchObject({ ok: false, reauth: true });
    expect(h.orders[0].paymentStatus).toBe("PAID");
    h.recent = true;
    expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "REFUNDED" })).toEqual({ ok: true });
    expect(h.orders[0].paymentStatus).toBe("REFUNDED");
    // undoing a refund needs the same confirmation
    h.recent = false;
    expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "PAID" })).toMatchObject({ reauth: true });
  });

  it("does not mark a cancelled or returned order as paid", async () => {
    for (const status of ["CANCELLED", "RETURNED"]) {
      h.orders[0].status = status;
      expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "PAID" })).toMatchObject({ ok: false, error: expect.stringContaining("cancelled or returned") });
      expect(h.orders[0].paymentStatus).toBe("UNPAID");
    }
  });

  it("taking back a recorded payment needs a fresh confirmation", async () => {
    await updatePaymentStatusAction({ orderId: "real", paymentStatus: "PAID" });
    h.recent = false;
    expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "UNPAID" })).toMatchObject({ ok: false, reauth: true });
    expect(h.orders[0].paymentStatus).toBe("PAID");
    h.recent = true;
    expect(await updatePaymentStatusAction({ orderId: "real", paymentStatus: "UNPAID" })).toEqual({ ok: true });
    expect(h.orders[0].paymentStatus).toBe("UNPAID");
  });

  it("needs a signed-in admin or staff member", async () => {
    h.requirePermission.mockRejectedValueOnce(new Error("redirect"));
    await expect(updatePaymentStatusAction({ orderId: "real", paymentStatus: "PAID" })).rejects.toThrow();
    expect(h.orders[0].paymentStatus).toBe("UNPAID");
  });
});