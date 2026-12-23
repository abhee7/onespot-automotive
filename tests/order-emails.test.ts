// New-order emails: who gets one, what it says, and that a failure never surfaces. The provider call is mocked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ order: null as unknown, settings: { businessName: "Onespot Automotive", phone: "+91 1", email: null as string | null } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/settings", () => ({ getStoreSettings: async () => h.settings }));
vi.mock("@/lib/db", () => ({ db: { order: { findUnique: async () => { if (h.order instanceof Error) throw h.order; return h.order; } } } }));

import { customerOrderEmail, sendOrderEmails, shopOrderEmail } from "@/services/order-emails";

const ORDER = {
  id: "o1", orderNumber: "OSA-2026-1", subtotal: 26000, shippingFee: 0, total: 26000, isDemo: false,
  shipName: "Asha\nTotal: 1", shipPhone: "9876543210", shipEmail: "asha@example.test", shipCity: "Pune", notes: "Visit http://spam.test\nnow",
  items: [
    { productName: "FuelX Pro+", variantTitle: null, quantity: 1, lineTotal: 13490, suppliedToOrder: true },
    { productName: "Altair", variantTitle: "Black", quantity: 1, lineTotal: 12510, suppliedToOrder: false },
  ],
};
type Sent = { from: string; to: string[]; subject: string; text: string; reply_to?: string };
const sent: Sent[] = [];
const provider = vi.fn(async (_url: string, init: RequestInit) => {
  sent.push(JSON.parse(String(init.body)) as Sent);
  return new Response("{}", { status: 200 });
});

beforeEach(() => {
  sent.length = 0;
  h.order = structuredClone(ORDER);
  h.settings.email = "shop@example.test";
  vi.stubGlobal("fetch", provider);
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("EMAIL_FROM", "Onespot <orders@shop.example>");
  vi.stubEnv("ORDER_ALERT_EMAIL", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("order emails", () => {
  it("tell the shop who to call and what to prepare, on lines the customer cannot fake", () => {
    const { subject, text } = shopOrderEmail(ORDER);
    expect(subject).toBe("New order OSA-2026-1: ₹26,000");
    expect(text).toContain("- 1 x FuelX Pro+: ₹13,490 (supplied to order)");
    expect(text).toContain("- 1 x Altair (Black): ₹12,510");
    expect(text).toContain("Customer: Asha Total: 1, Pune");
    expect(text.match(/^Total:/gm)).toHaveLength(1);
    expect(text).toContain("/admin/orders/o1");
  });

  it("never send a stranger anything that was typed at checkout, and never say it is paid", () => {
    const { text } = customerOrderEmail(ORDER, h.settings);
    for (const typed of ["Asha", "spam.test", "9876543210", "Pune,"]) expect(text).not.toContain(typed);
    expect(text).toContain("No payment has been taken");
    expect(text).toContain("/order-support");
  });

  it("go to the shop and the customer; replies reach the shop", async () => {
    await sendOrderEmails("OSA-2026-1");
    expect(sent.map((m) => m.to[0]).sort()).toEqual(["asha@example.test", "shop@example.test"]);
    expect(sent.find((m) => m.to[0] === "asha@example.test")?.reply_to).toBe("shop@example.test");
    vi.stubEnv("ORDER_ALERT_EMAIL", "alerts@example.test");
    sent.length = 0;
    await sendOrderEmails("OSA-2026-1");
    expect(sent.map((m) => m.to[0])).toContain("alerts@example.test");
  });

  it("skip the customer without the shop's own domain, and send nothing for demo orders or when email is off", async () => {
    vi.stubEnv("EMAIL_FROM", "onboarding@resend.dev");
    await sendOrderEmails("OSA-2026-1");
    expect(sent.map((m) => m.to[0])).toEqual(["shop@example.test"]);
    sent.length = 0;
    h.order = { ...ORDER, isDemo: true };
    await sendOrderEmails("OSA-2026-1");
    vi.stubEnv("RESEND_API_KEY", "");
    h.order = ORDER;
    await sendOrderEmails("OSA-2026-1");
    expect(sent).toHaveLength(0);
  });

  it("never throw, and log no personal data", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    h.order = new Error("asha@example.test");
    await expect(sendOrderEmails("OSA-2026-1")).resolves.toBeUndefined();
    h.order = ORDER;
    vi.stubGlobal("fetch", async () => { throw new Error("down"); });
    await expect(sendOrderEmails("OSA-2026-1")).resolves.toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain("asha");
  });
});