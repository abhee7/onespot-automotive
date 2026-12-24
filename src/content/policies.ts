// Returns, shipping and privacy policy texts. Plain English, and only what the shop really does:
// orders are confirmed by phone or email before any payment, no online payment is taken, delivery is within India,
// the shipping fee and contact details come from Admin > Settings. Edit the wording here; the pages only render it.
import { formatINR } from "@/lib/format";
import type { StoreSettings } from "@/types";

export type PolicyLink = { href: string; label: string };
export type PolicySection = { heading: string; paragraphs?: string[]; bullets?: string[]; after?: string[]; link?: PolicyLink };
export type Policy = {
  /** The page's own path, e.g. "/shipping". */
  href: string;
  slug: string;
  title: string;
  eyebrow: string;
  description: string;
  intro?: string[];
  sections: PolicySection[];
  /** Shown in a highlighted box after the sections. */
  statement?: string;
};

/** Shown under each policy and recorded with each order's acknowledgement. Change it whenever a text below changes. */
export const POLICIES_UPDATED = "23 December 2026";

/** Hours after delivery within which customers are asked to report a damaged, defective or wrong item. Guidance, not a cut-off. */
export const DAMAGE_REPORT_HOURS = 48;

export const NO_RETURNS_PATH = "/policies/no-returns-or-exchanges";
export const ORDER_SUPPORT_PATH = "/order-support";

/** Customer rights that no wording on this site may take away. Shown on the policy and at checkout. */
export const CONSUMER_RIGHTS_STATEMENT =
  "Nothing in this policy limits or excludes any consumer rights or remedies available under applicable Indian laws, including the Consumer Protection Act, 2019 and Consumer Protection (E-Commerce) Rules, 2020.";

export const POLICY_LINKS: PolicyLink[] = [
  { href: NO_RETURNS_PATH, label: "No returns or exchanges" },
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

/** The owner's No Returns or Exchanges policy (wording supplied 2026-12-23). */
export function noReturnsPolicy(s: StoreSettings): Policy {
  return {
    href: NO_RETURNS_PATH,
    slug: "no-returns-or-exchanges",
    eyebrow: "Policies",
    title: "No Returns or Exchanges",
    description: "Please read this policy carefully before placing an order.",
    intro: [
      `At ${s.businessName}, we strive to provide high-quality motorcycle accessories, performance parts and automotive products. Please read our policy carefully before placing an order.`,
    ],
    sections: [
      {
        heading: "1. No returns or exchanges",
        paragraphs: [
          "All purchases are considered final. We generally do not accept returns or exchanges for change of mind, incorrect product selection, incorrect motorcycle selection or other reasons unrelated to product defects or fulfilment errors.",
          "Customers should carefully verify the product description, specifications, compatibility, motorcycle model and manufacturing year before placing an order.",
          "This policy does not restrict any rights or remedies available under applicable consumer protection laws.",
        ],
      },
      {
        heading: "2. Damaged, defective or incorrect products",
        paragraphs: [
          `If you receive a damaged, defective or incorrectly supplied product, please contact us within ${DAMAGE_REPORT_HOURS} hours of delivery for prompt assistance. Please provide:`,
        ],
        bullets: [
          "Your order number.",
          "Clear photographs of the product.",
          "Photographs of the packaging and shipping label.",
          "An unboxing video, if available.",
          "A description of the issue.",
        ],
        after: [
          "An unboxing video helps us, but it is not required. We will still consider a genuine complaint without one.",
          `If more than ${DAMAGE_REPORT_HOURS} hours have passed, please still contact us: we review every report.`,
          `After verification, ${s.businessName} may offer a replacement, repair, refund or another appropriate resolution, depending on the circumstances and applicable law.`,
        ],
        link: { href: ORDER_SUPPORT_PATH, label: "Report a problem with an order" },
      },
      {
        heading: "3. Non-returnable products",
        paragraphs: ["The following products are generally not eligible for returns or exchanges for change-of-mind or incorrect-selection reasons:"],
        bullets: [
          "ECU units and electronic performance accessories.",
          "Electrical components and wiring kits.",
          "Customised or special-order products.",
          "Installed, modified or used products (except where a defect is found).",
          "Products damaged due to improper installation, misuse or negligence.",
          "Products with missing original packaging, accessories or components.",
        ],
        after: ["These exclusions do not remove statutory consumer rights or remedies for defective, deficient, damaged, spurious or incorrectly supplied products."],
      },
      {
        heading: "4. Compatibility and fitment",
        paragraphs: ["Customers are responsible for selecting products compatible with their motorcycle. Before purchasing, please verify:"],
        bullets: ["Motorcycle manufacturer.", "Model.", "Variant.", "Manufacturing year.", "Product specifications.", "Compatibility and fitment details."],
        after: [
          "If you are unsure about compatibility, please contact our team before purchasing.",
          "For ECU and performance products, professional installation and tuning by qualified technicians are recommended.",
        ],
      },
      {
        heading: "5. Refunds",
        paragraphs: [
          "Refunds may be considered where a product is verified as defective, incorrectly supplied, unavailable after order confirmation or otherwise eligible under applicable law.",
          "Approved refunds will be processed through the original payment method wherever possible. Processing times may depend on the payment provider or bank.",
        ],
      },
      {
        heading: "6. Order cancellation",
        paragraphs: [
          "Orders may be eligible for cancellation before dispatch.",
          "Once an order has been dispatched, cancellation may not be possible, except where required under applicable law.",
          "Please contact our support team as soon as possible for cancellation requests.",
        ],
      },
      {
        heading: "7. Contact us",
        paragraphs: [
          `For help with a damaged, defective or incorrectly supplied order: ${reachUs(s).charAt(0).toLowerCase()}${reachUs(s).slice(1)}.`,
          "Please mention your order number in all communications.",
        ],
        link: { href: "/contact", label: "Contact us" },
      },
    ],
    statement: CONSUMER_RIGHTS_STATEMENT,
  };
}

export function shippingPolicy(s: StoreSettings): Policy {
  return {
    href: "/shipping",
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
        paragraphs: [
          `If your parcel arrives damaged, please tell us within ${DAMAGE_REPORT_HOURS} hours of delivery, with photos of the parcel and the item.`,
          `If more than ${DAMAGE_REPORT_HOURS} hours have passed, please still contact us: we review every report.`,
        ],
        link: { href: ORDER_SUPPORT_PATH, label: "Report a problem with an order" },
      },
      { heading: "Installation", paragraphs: ["Fitting at our workshop in Pune is available on request. Ask us when you order."] },
      { heading: "Questions", paragraphs: [`${reachUs(s)}.`], link: { href: "/contact", label: "Contact us" } },
    ],
  };
}

export function privacyPolicy(s: StoreSettings, accounts = false): Policy {
  return {
    href: "/privacy",
    slug: "privacy",
    eyebrow: "Policies",
    title: "Privacy",
    description: `How ${s.businessName} collects, uses and protects your personal information.`,
    sections: [
      {
        heading: "What we collect",
        bullets: [
          "When you place an order: your name, phone number, email address, delivery address, any order notes, and the items you ordered.",
          ...(accounts ? ["If you open an account: your name and email address, and a password that is stored scrambled so nobody, including us, can read it. You can always order without an account."] : []),
          "When you send a message from the site: your name, your phone number or email, your message, and your motorcycle if you tell us.",
          "When you report a problem with an order: your contact details, your description of the problem, and any photos or videos you send. They are stored privately, are never shown on the website, and only our staff can see them.",
          "When you tap a WhatsApp button on a product: a note that someone opened a WhatsApp enquiry for that product. We do not record who you are. The conversation itself takes place on WhatsApp and is covered by WhatsApp's own privacy policy.",
        ],
      },
      {
        heading: "Stored on your own device",
        paragraphs: [
          "Your cart, wishlist, saved motorcycles, compared products and bike build are kept in your browser's storage on your device. The site uses them to look up current prices and stock, but we do not save them unless you place an order or send us an enquiry.",
          ...(accounts ? ["If you sign in to an account, one cookie keeps you signed in. It is removed when you sign out."] : []),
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
          `The companies that run this website for us store the information on our behalf: website hosting (Vercel), our database (Neon)${accounts ? ", customer sign-in (Supabase)" : ""} and product photos (Cloudinary). They may store it outside India.`,
          "Authorities, only when the law requires it.",
        ],
      },
      {
        heading: "How long we keep it",
        paragraphs: [
          "We keep order records for as long as accounting and tax law requires. We keep messages, problem reports and the photos or videos sent with them for as long as we need them to help you, and delete them on request when the law does not require us to keep them.",
        ],
      },
      {
        heading: "Your choices",
        paragraphs: [
          "You can ask us to show you the personal information we hold about you, to correct it, or to delete it, as allowed under India's Digital Personal Data Protection Act, 2023. You can also clear your cart, wishlist, saved motorcycles, compared products and bike build at any time by clearing your browser's storage for this site.",
        ],
      },
      { heading: "Contact", paragraphs: [`For any privacy question or request: ${reachUs(s).charAt(0).toLowerCase()}${reachUs(s).slice(1)}.`], link: { href: "/contact", label: "Contact us" } },
    ],
  };
}
