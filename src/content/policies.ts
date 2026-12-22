// Returns, shipping and privacy policy texts. Plain English, and only what the shop really does:
// orders are confirmed by phone or email before any payment, no online payment is taken, delivery is within India,
// the shipping fee and contact details come from Admin > Settings. Edit the wording here; the pages only render it.
import { formatINR } from "@/lib/format";
import type { StoreSettings } from "@/types";

export type PolicyLink = { href: string; label: string };
export type PolicySection = { heading: string; paragraphs?: string[]; bullets?: string[]; link?: PolicyLink };
export type Policy = { slug: "returns" | "shipping" | "privacy"; title: string; eyebrow: string; description: string; sections: PolicySection[] };

/** Shown under each policy. Change it whenever a text below changes. */
export const POLICIES_UPDATED = "23 December 2026";

/** Hours after delivery to report a damaged, faulty or wrong item. */
export const DAMAGE_REPORT_HOURS = 48;

export const POLICY_LINKS: PolicyLink[] = [
  { href: "/returns", label: "Returns & cancellations" },
  { href: "/shipping", label: "Shipping" },
  { href: "/privacy", label: "Privacy" },
];

/** "phone 98…, email …, or WhatsApp", built from whatever is set; falls back to the contact page. */
function reachUs(s: StoreSettings): string {
  const ways = [s.phone && `phone ${s.phone}`, s.email && `email ${s.email}`, s.whatsappNumber && "WhatsApp"].filter(Boolean) as string[];
  if (!ways.length) return "Contact us through the contact page";
  const list = ways.length > 1 ? `${ways.slice(0, -1).join(", ")} or ${ways[ways.length - 1]}` : ways[0];
  return `Contact us by ${list}, or through the contact page`;
}

function shippingCharge(s: StoreSettings): string {
  if (s.shippingFlatFee <= 0 || s.freeShippingThreshold <= 0) return "Delivery is free on every order.";
  return `Delivery costs a flat ${formatINR(s.shippingFlatFee)} per order. Orders of ${formatINR(s.freeShippingThreshold)} or more ship free. The charge is shown in your cart and at checkout before you place the order.`;
}

export function returnsPolicy(s: StoreSettings): Policy {
  return {
    slug: "returns",
    eyebrow: "Policies",
    title: "Returns & cancellations",
    description: "We do not accept returns or exchanges. Please read this before you order.",
    sections: [
      {
        heading: "No returns or exchanges",
        paragraphs: [
          `All sales are final. Once an order has been delivered, we do not accept returns or exchanges, and we do not give refunds for a change of mind, a part that is no longer wanted, or a part that was ordered for the wrong motorcycle.`,
          "This applies to every product on the site, including parts that have been fitted, used or taken out of their packaging.",
        ],
      },
      {
        heading: "Check fitment before you order",
        paragraphs: [
          "Every order is confirmed with you by phone or email before it is dispatched. That is the moment to check that the part suits your motorcycle, model and year. If you are unsure, ask us first: we are happy to help.",
          "PowerTRONIC and FuelX units are matched to one motorcycle, configuration and year. At checkout you confirm the motorcycle you are ordering for, so please check it carefully.",
        ],
      },
      {
        heading: "Damaged, faulty or wrong items",
        paragraphs: [
          `If your order arrives damaged, does not work, or is not the item you ordered, tell us within ${DAMAGE_REPORT_HOURS} hours of delivery. Send your order number and clear photos of the item and the packaging. We will check it and then repair it, replace it, or refund what you paid for that item.`,
          "Please keep the item and all its packaging until we have looked into it. This is not a return for a change of mind.",
        ],
      },
      {
        heading: "Cancelling an order",
        bullets: [
          "You can cancel an order at any time before it is dispatched. Just tell us your order number.",
          "We do not take payment when you place an order, so in most cases there is nothing to refund.",
          "If you have already paid and the order has not been dispatched, we refund the full amount using the same method you paid with.",
          "Once an order has been dispatched, it cannot be cancelled.",
        ],
      },
      {
        heading: "If we cancel an order",
        paragraphs: [
          "Sometimes a part is no longer available from the manufacturer, or it turns out not to fit your motorcycle. In that case we tell you and cancel the order. If you have already paid, we refund the full amount, including any delivery charge.",
        ],
      },
      {
        heading: "Manufacturer warranty",
        paragraphs: [
          "Some products carry the manufacturer's own warranty. Where they do, warranty claims follow the manufacturer's terms, and we help you contact them.",
        ],
      },
      { heading: "Questions", paragraphs: [`${reachUs(s)}. Please have your order number ready.`], link: { href: "/contact", label: "Contact us" } },
    ],
  };
}

export function shippingPolicy(s: StoreSettings): Policy {
  return {
    slug: "shipping",
    eyebrow: "Policies",
    title: "Shipping",
    description: "How we confirm, dispatch and deliver your order.",
    sections: [
      { heading: "Where we deliver", paragraphs: ["We deliver to addresses in India only."] },
      { heading: "Delivery charge", paragraphs: [shippingCharge(s)] },
      {
        heading: "How it works",
        bullets: [
          "You place your order on the site. No payment is taken at this point.",
          "We contact you by phone or email to confirm the order, check fitment and availability, and agree how you pay.",
          "We dispatch the order once it is confirmed and paid, and let you know when it is on its way.",
        ],
      },
      {
        heading: "When it arrives",
        paragraphs: [
          "Delivery time depends on your location and on whether the part is in stock. We tell you the expected dispatch date when we confirm your order.",
          'Products marked "Supplied to order" are ordered from the manufacturer for your motorcycle, so they take longer than items in stock. We give you an estimate when we confirm the order.',
        ],
      },
      {
        heading: "Damaged in transit",
        paragraphs: [`If your parcel arrives damaged, tell us within ${DAMAGE_REPORT_HOURS} hours of delivery, with photos of the parcel and the item.`],
        link: { href: "/returns", label: "Damaged, faulty or wrong items" },
      },
      { heading: "Installation", paragraphs: ["Fitting at our workshop in Pune is available on request. Ask us when you order."] },
      { heading: "Questions", paragraphs: [`${reachUs(s)}.`], link: { href: "/contact", label: "Contact us" } },
    ],
  };
}

export function privacyPolicy(s: StoreSettings): Policy {
  return {
    slug: "privacy",
    eyebrow: "Policies",
    title: "Privacy",
    description: `How ${s.businessName} collects, uses and protects your personal information.`,
    sections: [
      {
        heading: "What we collect",
        bullets: [
          "When you place an order: your name, phone number, email address, delivery address, any order notes, and the items you ordered.",
          "When you send a message from the site: your name, your phone number or email, your message, and your motorcycle if you tell us.",
          "When you tap a WhatsApp button on a product: a note that someone opened a WhatsApp enquiry for that product. We do not record who you are. The conversation itself takes place on WhatsApp and is covered by WhatsApp's own privacy policy.",
        ],
      },
      {
        heading: "Stored on your own device",
        paragraphs: [
          "Your cart, wishlist and saved motorcycles are kept in your browser's storage on your device. They are not sent to us until you place an order.",
          "We do not use advertising or tracking cookies, and we do not use analytics tools that follow you across the site.",
          "The contact page shows our workshop on a Google map. When the map loads, Google may set its own cookies, and Google's privacy policy applies to them.",
        ],
      },
      {
        heading: "Protecting the site",
        paragraphs: [
          "To stop spam and abuse, we briefly use a scrambled (hashed) form of your internet address to limit how many messages or orders can be sent in a short time.",
        ],
      },
      {
        heading: "How we use it",
        bullets: [
          "To confirm, deliver and support your order.",
          "To reply to your messages.",
          "To keep the accounting and tax records the law requires.",
        ],
        paragraphs: ["We do not sell your information, and we do not send you marketing messages unless you ask us to."],
      },
      {
        heading: "Who we share it with",
        bullets: [
          "The courier who delivers your order receives your name, phone number and address.",
          "The companies that run this website for us store the information on our behalf: website hosting (Vercel), our database (Neon) and product photos (Cloudinary). They may store it outside India.",
          "Authorities, only when the law requires it.",
        ],
      },
      {
        heading: "How long we keep it",
        paragraphs: [
          "We keep order records for as long as accounting and tax law requires. We keep messages for as long as we need them to help you, and delete them on request when the law does not require us to keep them.",
        ],
      },
      {
        heading: "Your choices",
        paragraphs: [
          "You can ask us to show you the personal information we hold about you, to correct it, or to delete it, as allowed under India's Digital Personal Data Protection Act, 2023. You can also clear your cart, wishlist and saved motorcycles at any time by clearing your browser's storage for this site.",
        ],
      },
      { heading: "Contact", paragraphs: [`For any privacy question or request: ${reachUs(s).charAt(0).toLowerCase()}${reachUs(s).slice(1)}.`], link: { href: "/contact", label: "Contact us" } },
    ],
  };
}
