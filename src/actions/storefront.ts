"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/settings";
import { reportError } from "@/lib/audit";
import { canEmailCustomers } from "@/lib/email";
import { clientIp, overLimit } from "@/lib/rate-limit";
import { CheckoutError, normalisePhone, placeOrder, resolveCart, mergeItems, type PlacedOrder as PlacedOrderDTO } from "@/services/checkout";
import { sendOrderEmails } from "@/services/order-emails";
import { publicProductWhere } from "@/services/visibility";
import type { LineFitment } from "@/lib/policy/fitment";
import { cartItemsSchema, checkoutSchema, enquirySchema } from "@/validations/storefront";
import type { ActionResult } from "@/types";

/** `confirmationEmail`: the shop can email customers and is sending this one a confirmation. */
export type PlacedOrder = PlacedOrderDTO & { confirmationEmail: boolean };

/** After the response, so the customer does not wait. The order is saved by now: nothing here may make it look failed. */
function emailLater(orderNumber: string) {
  try {
    after(() => sendOrderEmails(orderNumber));
  } catch {
    void sendOrderEmails(orderNumber); // outside a request (tests); it never rejects
  }
}

const TEN_MIN = 10 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/**
 * Checkout. Never takes payment: StoreSetting.demoMode decides whether this is a demo or a real order, and `shownAsDemo`
 * is what the customer's page said, so nobody places a real order on a page that called it a demo (or the reverse).
 * Prices, stock and shipping are recomputed
 * on the server from the database — client-supplied prices are ignored. Items are
 * `{ productId, variantId?, quantity }`; non-public products/variants are rejected and stock is
 * checked and decremented at variant level when a variant is used (see services/checkout.ts).
 */
export async function placeOrderAction(
  rawCustomer: unknown,
  rawItems: unknown,
  shownAsDemo: unknown,
): Promise<ActionResult<PlacedOrder>> {
  const customer = checkoutSchema.safeParse(rawCustomer);
  if (!customer.success) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: customer.error.flatten().fieldErrors };
  }
  const items = cartItemsSchema.safeParse(rawItems);
  if (!items.success) return { ok: false, error: items.error.issues[0]?.message ?? "Invalid cart" };
  if (await overLimit("order", await clientIp(), 8, TEN_MIN)) {
    return { ok: false, error: "Too many orders from this device. Please wait a few minutes and try again." };
  }
  // the same person from many devices: both counters are counted, even when the first one is already over
  const [byPhone, byEmail] = await Promise.all([overLimit("order-phone", normalisePhone(customer.data.phone), 5, HOUR), overLimit("order-email", customer.data.email, 5, HOUR)]);
  if (byPhone || byEmail) {
    return { ok: false, error: "Several orders were placed with these contact details in the last hour. Please wait a while, or message us on WhatsApp." };
  }

  const settings = await getStoreSettings();
  if (shownAsDemo !== settings.demoMode) {
    return { ok: false, error: "Our checkout has just changed. Please reload this page and place your order again." };
  }

  try {
    const data = await placeOrder(db, customer.data, items.data, settings, settings.demoMode);
    revalidatePath("/admin", "layout");
    if (!data.isDemo) emailLater(data.orderNumber);
    return { ok: true, data: { ...data, confirmationEmail: !data.isDemo && canEmailCustomers() } };
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, error: e.message, ...(e.field ? { fieldErrors: { [e.field]: [e.message] } } : {}) };
    await reportError("placeOrderAction", e);
    return { ok: false, error: "We couldn't place your order right now. Please try again." };
  }
}

export type ValidatedLine = {
  productId: string;
  variantId: string | null;
  variantTitle: string | null;
  price: number;
  stock: number;
  toOrder: boolean;
  available: boolean;
  name: string;
  fitment: LineFitment | null;
  electrical: boolean;
};

/** Re-prices cart lines from the database (used by cart/checkout to show authoritative prices & stock). */
export async function validateCart(rawItems: unknown): Promise<ActionResult<{ lines: ValidatedLine[] }>> {
  const parsed = cartItemsSchema.safeParse(rawItems);
  if (!parsed.success) return { ok: true, data: { lines: [] } };
  if (await overLimit("cart", await clientIp(), 60, TEN_MIN)) return { ok: false, error: "Too many requests. Please wait a few minutes and try again." };
  const resolved = await resolveCart(db, mergeItems(parsed.data));
  return {
    ok: true,
    data: {
      lines: resolved.map((r) => ({
        productId: r.productId,
        variantId: r.variantId,
        variantTitle: r.variantTitle,
        price: r.unitPrice,
        stock: r.stock,
        toOrder: r.toOrder,
        available: r.available && (r.toOrder || r.stock > 0),
        name: r.name,
        fitment: r.fitment,
        electrical: r.electrical,
      })),
    },
  };
}

export async function submitEnquiry(raw: unknown): Promise<ActionResult> {
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;
  // Honeypot: bots fill every field. Pretend success, store nothing.
  if (d.website) return { ok: true };
  if (!d.email && !d.phone) {
    return { ok: false, error: "Add an email or phone number so we can reply.", fieldErrors: { email: ["Email or phone is required"] } };
  }
  if (await overLimit("enquiry", await clientIp(), 6, TEN_MIN)) {
    return { ok: false, error: "You've sent several messages already. Please wait a few minutes, or reach us on WhatsApp." };
  }
  let productId: string | null = null;
  if (d.productId) {
    const p = await db.product.findFirst({ where: { ...publicProductWhere, id: d.productId }, select: { id: true } });
    productId = p?.id ?? null;
  }
  try {
    const customer = d.email ? await db.customer.findUnique({ where: { email: d.email }, select: { id: true } }) : null;
    await db.enquiry.create({
      data: {
        type: d.type,
        name: d.name,
        email: d.email || null,
        phone: d.phone || null,
        subject: d.subject || null,
        message: d.message,
        bikeModel: d.bikeModel || null,
        productId,
        customerId: customer?.id ?? null,
      },
    });
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    await reportError("submitEnquiry", e);
    return { ok: false, error: "We couldn't send your message right now. Please try again." };
  }
}

/** Fire-and-forget log when a visitor taps a WhatsApp enquiry button for a product. */
export async function logWhatsAppEnquiry(productId: string): Promise<void> {
  if (typeof productId !== "string" || productId.length > 50) return;
  // silent cap: analytics-style log, never worth an error for the visitor
  if (await overLimit("wa", await clientIp(), 20, TEN_MIN)) return;
  const p = await db.product.findFirst({ where: { ...publicProductWhere, id: productId }, select: { id: true, name: true } });
  if (!p) return;
  // a record of interest, not a message to answer: the conversation itself happens on WhatsApp, so it is never NEW
  await db.enquiry.create({
    data: {
      type: "WHATSAPP",
      status: "CLOSED",
      name: "WhatsApp visitor",
      message: `Opened a WhatsApp enquiry for ${p.name}.`,
      adminNote: "Logged automatically when a visitor opened WhatsApp from this product. Any conversation is in WhatsApp.",
      productId: p.id,
    },
  });
}
