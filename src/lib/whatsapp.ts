// Reusable WhatsApp enquiry helpers (client- and server-safe).
// The business number is configurable: StoreSetting.whatsappNumber (admin) →
// NEXT_PUBLIC_WHATSAPP_NUMBER (env). If neither is set, WhatsApp links go to the
// contact page instead: a wa.me link without a number only opens WhatsApp's share
// screen, so the customer's message would reach nobody.

import { formatINR } from "./format";

/** Where a WhatsApp link points when no business number is set. */
export const WHATSAPP_FALLBACK_HREF = "/contact";

/**
 * The number as wa.me needs it: country code and digits only. A 10-digit Indian mobile number (starting 6-9, optionally
 * with a leading 0) gets 91 in front, because without a country code wa.me would reach a number in another country.
 * Anything else must already be 11-15 digits with its country code.
 */
export function normalizeWhatsAppNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (/^0[6-9]\d{9}$/.test(digits)) digits = digits.slice(1);
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  return /^[1-9]\d{10,14}$/.test(digits) ? digits : null;
}

export function resolveWhatsAppNumber(settingsNumber?: string | null): string | null {
  return normalizeWhatsAppNumber(settingsNumber) ?? normalizeWhatsAppNumber(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);
}

/** A wa.me chat link with the message filled in, or the contact page when there is no number to send it to. */
export function buildWhatsAppUrl(message: string, number?: string | null): string {
  const n = normalizeWhatsAppNumber(number);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(message)}` : WHATSAPP_FALLBACK_HREF;
}

/** Anchor props for a WhatsApp link: a new tab for WhatsApp, the same tab for the contact-page fallback. */
export function whatsAppLinkProps(message: string, number?: string | null): { href: string; target?: "_blank"; rel?: string } {
  const href = buildWhatsAppUrl(message, number);
  return href === WHATSAPP_FALLBACK_HREF ? { href } : { href, target: "_blank", rel: "noopener noreferrer" };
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
