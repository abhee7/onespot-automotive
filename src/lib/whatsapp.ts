// Reusable WhatsApp enquiry helpers (client- and server-safe).
// The business number is configurable: StoreSetting.whatsappNumber (admin) →
// NEXT_PUBLIC_WHATSAPP_NUMBER (env). If neither is set we open WhatsApp's share
// screen without a recipient so the button still works in the demo.

import { formatINR } from "./format";

export function normalizeWhatsAppNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits : null;
}

export function resolveWhatsAppNumber(settingsNumber?: string | null): string | null {
  return normalizeWhatsAppNumber(settingsNumber) ?? normalizeWhatsAppNumber(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);
}

export function buildWhatsAppUrl(message: string, number?: string | null): string {
  const text = encodeURIComponent(message);
  const n = normalizeWhatsAppNumber(number);
  return n ? `https://wa.me/${n}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function productEnquiryMessage(p: { name: string; price: number; url: string; sku?: string }): string {
  return [
    "Hi Onespot Automotive, I'm interested in this product:",
    "",
    `*${p.name}*`,
    p.sku ? `SKU: ${p.sku}` : null,
    `Price: ${formatINR(p.price)}`,
    p.url,
    "",
    "Is it available, and will it fit my bike?",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

export function generalEnquiryMessage(topic?: string): string {
  return topic
    ? `Hi Onespot Automotive, I'd like to know more about: ${topic}`
    : "Hi Onespot Automotive, I'd like to know more about your accessories and modifications.";
}
