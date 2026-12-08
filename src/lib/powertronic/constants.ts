// Shared constants and customer-display rules for Race Dynamics PowerTRONIC fitments.
// These rules decide what a customer may be told — keep every storefront surface going through them.

export const POWERTRONIC = {
  productSku: "RD-POWERTRONIC-ECU",
  productSlug: "race-dynamics-powertronic-ecu",
  productName: "PowerTRONIC ECU",
  brandName: "Race Dynamics",
  brandSlug: "race-dynamics",
  categoryName: "Performance Electronics",
  categorySlug: "performance-electronics",
  pagePath: "/powertronic",
  listPath: "/powertronic/motorcycles",
  officialSites: [
    { label: "Race Dynamics", url: "https://racedynamics.com/" },
    { label: "PowerTRONIC product information", url: "https://racedynamics.com/powertronic-ecu/" },
    { label: "PowerTRONIC", url: "https://powertronicecu.com/" },
  ],
  accessories: [
    { sku: "RD-PT-MAP-SWITCH", slug: "race-dynamics-powertronic-map-switch", name: "PowerTRONIC Map Switch" },
    { sku: "RD-PT-QUICKSHIFTER", slug: "race-dynamics-powertronic-quickshifter", name: "PowerTRONIC Quickshifter" },
  ],
  notFoundMessage: "Can't find your motorcycle? Contact our team for compatibility assistance.",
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
 * compatible; discontinued / unsupported records are never presented as available.
 */
export function customerFitmentView(f: { status: FitmentStatusValue; isActive: boolean; lastVerifiedAt?: Date | string | null }): CustomerFitmentView {
  if (!f.isActive) return { visible: false, confirmed: false, available: false, label: "", explanation: "", tone: "unavailable" };
  switch (f.status) {
    case "OFFICIALLY_VERIFIED":
      return {
        visible: true,
        confirmed: true,
        available: true,
        label: "Compatible",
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
        label: "To be confirmed",
        explanation:
          "This motorcycle is on our PowerTRONIC reference list, but compatibility has not been confirmed with Race Dynamics yet. Our team will confirm the exact fitment for your bike before you order.",
        tone: "pending",
      };
  }
}

/** The Onespot price may be shown only when an admin has set and approved it. */
export function customerPrice(f: { onespotPrice: number | null; priceApproved: boolean }): number | null {
  return f.priceApproved && f.onespotPrice && f.onespotPrice > 0 ? f.onespotPrice : null;
}

/** The manufacturer reference MRP may be shown only once it has been confirmed against an official source. */
export function customerMrp(f: { referenceMrp: number | null; mrpConfirmedAt: Date | string | null }): number | null {
  return f.mrpConfirmedAt && f.referenceMrp && f.referenceMrp > 0 ? f.referenceMrp : null;
}
