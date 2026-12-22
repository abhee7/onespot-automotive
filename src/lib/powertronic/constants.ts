// Shared constants and customer-display rules for Race Dynamics PowerTRONIC fitments.
// These rules decide what a customer may be told — keep every storefront surface going through them.

export const POWERTRONIC = {
  productSku: "RD-POWERTRONIC-ECU",
  productSlug: "race-dynamics-powertronic-ecu",
  productName: "PowerTRONIC ECU",
  brandName: "Race Dynamics",
  brandSlug: "race-dynamics",
  /** same values as ECU_CATEGORY in lib/ecu/families.ts (which imports this file, so they cannot be read from there) */
  categoryName: "ECU & Fuel Management",
  categorySlug: "ecu-fuel-management",
  pagePath: "/powertronic",
  /** The PowerTRONIC collection: every motorcycle-specific listing, filterable. */
  listPath: "/brands/race-dynamics/powertronic",
  /** Old list URL; permanently redirects to `listPath` (query preserved). */
  legacyListPath: "/powertronic/motorcycles",
  /** Tag carried by every motorcycle-specific listing product. */
  collectionTag: "collection:powertronic",
  officialSites: [
    { label: "Race Dynamics", url: "https://racedynamics.com/" },
    { label: "PowerTRONIC product information", url: "https://racedynamics.com/powertronic-ecu/" },
    { label: "PowerTRONIC", url: "https://powertronicecu.com/" },
  ],
  accessories: [
    { sku: "RD-PT-MAP-SWITCH", slug: "race-dynamics-powertronic-map-switch", name: "PowerTRONIC Map Switch" },
    { sku: "RD-PT-QUICKSHIFTER", slug: "race-dynamics-powertronic-quickshifter", name: "PowerTRONIC Quickshifter" },
  ],
  notFoundMessage: "Can't find your motorcycle? Contact Onespot Automotive for compatibility assistance.",
} as const;

export const FITMENT_STATUSES = [
  "SOURCE_DOCUMENT",
  "NEEDS_VERIFICATION",
  "OFFICIALLY_VERIFIED",
  "DISCONTINUED",
  "NOT_CURRENTLY_SUPPORTED",
] as const;
export type FitmentStatusValue = (typeof FITMENT_STATUSES)[number];

export const FITMENT_SOURCE_TYPES = ["SOURCE_DOCUMENT", "OFFICIAL_WEBSITE", "MANUFACTURER_CONFIRMATION", "MANUAL"] as const;
export type FitmentSourceTypeValue = (typeof FITMENT_SOURCE_TYPES)[number];

/** Admin-facing labels. */
export const FITMENT_STATUS_LABEL: Record<FitmentStatusValue, string> = {
  SOURCE_DOCUMENT: "Source document",
  NEEDS_VERIFICATION: "Needs verification",
  OFFICIALLY_VERIFIED: "Officially verified",
  DISCONTINUED: "Discontinued",
  NOT_CURRENTLY_SUPPORTED: "Not currently supported",
};

export const FITMENT_SOURCE_LABEL: Record<FitmentSourceTypeValue, string> = {
  SOURCE_DOCUMENT: "Owner reference document",
  OFFICIAL_WEBSITE: "Official website",
  MANUFACTURER_CONFIRMATION: "Manufacturer confirmation",
  MANUAL: "Manual entry",
};

export type CustomerTone = "verified" | "pending" | "unavailable";

export type CustomerFitmentView = {
  /** false = never show this record to customers */
  visible: boolean;
  /** true only for officially verified records */
  confirmed: boolean;
  /** true when the product may be enquired about / ordered for this bike */
  available: boolean;
  label: string;
  explanation: string;
  tone: CustomerTone;
};

/**
 * What a customer may be told about one fitment record. Unverified records are never presented as
 * compatible; discontinued / unsupported records are never presented as available. A PowerTRONIC whose V3 / V4
 * generation still needs the manufacturer's confirmation is "To be confirmed" too: which unit fits is not settled.
 * (FuelX has no generations, so pass `productLine` for other product lines.)
 */
export function customerFitmentView(f: {
  status: FitmentStatusValue;
  isActive: boolean;
  lastVerifiedAt?: Date | string | null;
  generationStatus?: string | null;
  productLine?: string;
}): CustomerFitmentView {
  if (!f.isActive) return { visible: false, confirmed: false, available: false, label: "", explanation: "", tone: "unavailable" };
  switch (f.status) {
    case "OFFICIALLY_VERIFIED":
      if (f.generationStatus === "NEEDS_MANUFACTURER_CONFIRMATION" && (f.productLine ?? "POWERTRONIC") === "POWERTRONIC") {
        return {
          visible: true,
          confirmed: false,
          available: true,
          label: "Compatibility needs confirmation",
          explanation: "Race Dynamics lists this motorcycle, but the right ECU version for it has not been confirmed yet. Our team will confirm the exact unit for your bike before you order.",
          tone: "pending",
        };
      }
      return {
        visible: true,
        confirmed: true,
        available: true,
        label: "Officially verified compatible",
        explanation: "Listed by Race Dynamics for this motorcycle. We still confirm your exact bike before installation.",
        tone: "verified",
      };
    case "DISCONTINUED":
      return {
        visible: true,
        confirmed: false,
        available: false,
        label: "Discontinued",
        explanation: "A PowerTRONIC for this model is no longer offered. Contact us and we will check alternatives.",
        tone: "unavailable",
      };
    case "NOT_CURRENTLY_SUPPORTED":
      return {
        visible: true,
        confirmed: false,
        available: false,
        label: "Not currently supported",
        explanation: "PowerTRONIC is not currently offered for this model. Contact us and we will check alternatives.",
        tone: "unavailable",
      };
    default:
      return {
        visible: true,
        confirmed: false,
        available: true,
        label: "Compatibility needs confirmation",
        explanation:
          "This motorcycle is on our PowerTRONIC reference list, but compatibility has not been confirmed with Race Dynamics yet. Our team will confirm the exact fitment for your bike before you order.",
        tone: "pending",
      };
  }
}

// ───────────────────────── Listing product (the ONLY Onespot price and publish state)

/** The fields of a motorcycle-specific listing Product the customer rules look at. */
export type ListingState = { status: string; isActive: boolean; priceApproved: boolean; price: number };

/**
 * A listing is public (has a product page, can be bought) only when it is PUBLISHED, active and carries an
 * approved price above ₹0 — the same rule as `publicProductWhere`, so a link never leads to a 404.
 */
export function isListingPublic(l: ListingState | null | undefined): boolean {
  return !!l && l.status === "PUBLISHED" && l.isActive && l.priceApproved && Number.isInteger(l.price) && l.price > 0;
}

/** The Onespot price may be shown only for a public listing (PUBLISHED + approved + above ₹0); otherwise "Price on request". */
export function customerPrice(l: ListingState | null | undefined): number | null {
  return l && isListingPublic(l) ? l.price : null;
}

export const PRICE_ON_REQUEST = "Price on request";

// ───────────────────────── Manufacturer MRP (Race Dynamics 2026 price list)

export const MRP_LABEL = "MRP (Race Dynamics 2026 price list)";
export const MRP_VERIFICATIONS = ["PDF_ONLY", "MATCHES_OFFICIAL", "DIFFERS_FROM_OFFICIAL"] as const;
export type MrpVerificationValue = (typeof MRP_VERIFICATIONS)[number];

/**
 * The PDF reference MRP may be shown (labelled `MRP_LABEL`), except when it is known to differ from the official
 * website — then no MRP is shown at all. The official price is never shown in its place.
 */
export function customerMrp(f: { referenceMrp: number | null; mrpVerification: MrpVerificationValue | string }): number | null {
  if (f.mrpVerification === "DIFFERS_FROM_OFFICIAL") return null;
  return f.referenceMrp && Number.isInteger(f.referenceMrp) && f.referenceMrp > 0 ? f.referenceMrp : null;
}

// ───────────────────────── ECU generation (V3 / V4)

export const GENERATION_STATUSES = [
  "V3_VERIFIED",
  "V4_VERIFIED",
  "MULTIPLE_VERSIONS",
  "NEEDS_MANUFACTURER_CONFIRMATION",
  "NOT_FOUND_ON_OFFICIAL_SITE",
] as const;
export type GenerationStatusValue = (typeof GENERATION_STATUSES)[number];
export type EcuGeneration = "V3" | "V4";

export const GENERATION_TBC = "To be confirmed";

/** Only a verified generation is ever shown; everything else is "To be confirmed" (V4 is never assumed). */
export function customerGeneration(status: GenerationStatusValue | string | null | undefined): EcuGeneration | null {
  if (status === "V3_VERIFIED") return "V3";
  if (status === "V4_VERIFIED") return "V4";
  return null;
}

/** "PowerTRONIC V3" / "PowerTRONIC V4" / "To be confirmed". */
export function generationLabel(g: EcuGeneration | null): string {
  return g ? `PowerTRONIC ${g}` : GENERATION_TBC;
}

/**
 * Spec rows that name an ECU generation (e.g. "Product: PowerTRONIC V4", "ECU generation: V3") are dropped from a
 * listing page; the listing's own verified generation is shown in their place, so a V3 bike is never described as V4.
 * The row that names the motorcycle stays: "Yamaha R15 V3" is the bike's own name.
 */
export function generationNeutralSpecs<T extends { label: string; value: string }>(specs: readonly T[]): T[] {
  const names = /\bV\s?[34]\b|generation/i;
  const bikeRow = (s: T) => /^(motorcycle|bike|model)\b/i.test(s.label.trim()) && !/powertronic|\becu\b/i.test(s.value);
  return specs.filter((s) => !names.test(s.label) && (bikeRow(s) || !names.test(s.value)));
}

// ───────────────────────── Listing gallery

export type GalleryImageRow = { url: string; alt: string; permission: string; ecuGeneration?: string | null };

/**
 * Images for a listing product page:
 * 1. the listing's own UPLOADED images, if it has any;
 * 2. otherwise the family product's (RD-POWERTRONIC-ECU) UPLOADED images whose `ecuGeneration` equals the listing's
 *    VERIFIED generation — never a different generation (no V4 photos on a V3 bike);
 * 3. otherwise none (unverified generation → no fallback photos).
 * `isAllowedUrl` should be the storefront image-host allow-list; rows failing it are dropped.
 */
export function selectListingGallery<T extends GalleryImageRow>(opts: {
  own: T[];
  family: T[];
  generation: EcuGeneration | null;
  isAllowedUrl?: (url: string) => boolean;
}): { images: T[]; source: "own" | "family" | "none" } {
  const ok = (r: T) => r.permission === "UPLOADED" && (opts.isAllowedUrl ? opts.isAllowedUrl(r.url) : true);
  const own = opts.own.filter(ok);
  if (own.length) return { images: own, source: "own" };
  if (!opts.generation) return { images: [], source: "none" };
  const family = opts.family.filter((r) => ok(r) && r.ecuGeneration === opts.generation);
  return family.length ? { images: family, source: "family" } : { images: [], source: "none" };
}
