import "server-only";

import { NO_RETURNS_PATH, ORDER_SUPPORT_PATH } from "@/content/policies";
import { db } from "@/lib/db";
import { canEmailCustomers, emailConfigured, sendEmail } from "@/lib/email";
import { formatINR } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";

export type OrderEmailData = {
  id: string;
  orderNumber: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  shipName: string;
  shipPhone: string;
  shipCity: string;
  notes: string | null;
  items: { productName: string; variantTitle: string | null; quantity: number; lineTotal: number; suppliedToOrder: boolean }[];
};
type Contact = { businessName: string; phone: string | null };

/** What a customer typed, kept on one line so it cannot fake extra lines of the message. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const itemLines = (o: OrderEmailData) =>
  o.items.map((i) => `- ${i.quantity} x ${i.productName}${i.variantTitle ? ` (${i.variantTitle})` : ""}: ${formatINR(i.lineTotal)}${i.suppliedToOrder ? " (supplied to order)" : ""}`);
const totals = (o: OrderEmailData) => [
  `Subtotal: ${formatINR(o.subtotal)}`,
  `Shipping: ${o.shippingFee ? formatINR(o.shippingFee) : "Free"}`,
  `Total: ${formatINR(o.total)}`,
];

/** To the shop: who to call, what to prepare, and where to open it. */
export function shopOrderEmail(o: OrderEmailData): { subject: string; text: string } {
  return {
    subject: `New order ${o.orderNumber}: ${formatINR(o.total)}`,
    text: [
      `New order ${o.orderNumber}`,
      "",
      ...itemLines(o),
      "",
      ...totals(o),
      "Payment: not paid. Confirm the order with the customer first.",
      "",
      `Customer: ${oneLine(o.shipName)}, ${oneLine(o.shipCity)}`,
      `Phone: ${oneLine(o.shipPhone)}`,
      ...(o.notes ? [`Note from the customer: ${oneLine(o.notes)}`] : []),
      "",
      `Open the order: ${absoluteUrl(`/admin/orders/${o.id}`)}`,
    ].join("\n"),
  };
}

/**
 * To the customer. Anyone can type any address at checkout, so this never repeats what was typed (name, notes,
 * delivery address): otherwise the shop could be used to send strangers someone else's words.
 */
export function customerOrderEmail(o: OrderEmailData, shop: Contact): { subject: string; text: string } {
  return {
    subject: `We have received your order ${o.orderNumber}`,
    text: [
      "Hello,",
      "",
      `Thank you for your order with ${shop.businessName}. Your order number is ${o.orderNumber}.`,
      "",
      ...itemLines(o),
      "",
      ...totals(o),
      "",
      "No payment has been taken. We will contact you to confirm your order, including fitment and availability, and then agree payment and delivery. Please do not pay before we have confirmed it.",
      "",
      `Check your order or report a problem: ${absoluteUrl(ORDER_SUPPORT_PATH)}`,
      `No Returns or Exchanges policy: ${absoluteUrl(NO_RETURNS_PATH)}`,
      ...(shop.phone ? [`Phone: ${shop.phone}`] : []),
      "",
      "If you did not place this order, please tell us and we will cancel it.",
      "",
      shop.businessName,
    ].join("\n"),
  };
}

/** Emails for a real order. Never throws: the order is already saved, whatever happens to its emails. */
export async function sendOrderEmails(orderNumber: string): Promise<void> {
  if (!emailConfigured()) return;
  try {
    const [o, settings] = await Promise.all([
      db.order.findUnique({
        where: { orderNumber },
        select: {
          id: true, orderNumber: true, subtotal: true, shippingFee: true, total: true, notes: true, isDemo: true,
          shipName: true, shipPhone: true, shipEmail: true, shipCity: true,
          items: { select: { productName: true, variantTitle: true, quantity: true, lineTotal: true, suppliedToOrder: true } },
        },
      }),
      getStoreSettings(),
    ]);
    if (!o || o.isDemo) return;
    const shopEmail = process.env.ORDER_ALERT_EMAIL || settings.email;
    const shop = shopOrderEmail(o);
    const customer = customerOrderEmail(o, settings);
    await Promise.all([
      shopEmail ? sendEmail(shopEmail, shop.subject, shop.text) : console.warn("[order-emails] no ORDER_ALERT_EMAIL or shop email set"),
      canEmailCustomers() ? sendEmail(o.shipEmail, customer.subject, customer.text, settings.email) : null,
    ]);
  } catch (e) {
    console.error("[order-emails] not sent", orderNumber, e instanceof Error ? e.name : "unknown error"); // no personal data in the logs
  }
}