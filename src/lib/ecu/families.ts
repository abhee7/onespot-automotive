// Race Dynamics performance product lines: the one place that says how PowerTRONIC and FuelX differ.
// Pure and client-safe. PowerTRONIC and FuelX compatibility are separate records and are never derived from each other.
import { POWERTRONIC } from "../powertronic/constants";
import type { EcuFamilyKey } from "./parse-title";

export const PRODUCT_LINES = ["POWERTRONIC", "FUELX_LITE", "FUELX_PRO", "FUELX_PRO_PLUS"] as const;
export type ProductLine = (typeof PRODUCT_LINES)[number];
export type FuelxLine = Exclude<ProductLine, "POWERTRONIC">;

/** Subcategory of the main category "Performance Accessories". Holds both PowerTRONIC and FuelX products. */
export const ECU_CATEGORY = {
  name: "ECU & Fuel Management",
  slug: "ecu-fuel-management",
  parentSlug: "performance-accessories",
  /** the inactive category the PowerTRONIC importer used before subcategories existed; renamed in place */
  legacySlug: "performance-electronics",
  tagline: "PowerTRONIC ECUs and FuelX fuel tuning",
  description: "Race Dynamics PowerTRONIC piggyback ECUs and FuelX fuel optimisers, listed by motorcycle, variant and year.",
} as const;

export const RACE_DYNAMICS = { brandName: "Race Dynamics", brandSlug: "race-dynamics", officialStore: "https://powertronicecu.com/" } as const;

export const FUELX = {
  name: "FuelX",
  listPath: "/brands/race-dynamics/fuelx",
  adminPath: "/admin/fuelx",
  collectionTag: "collection:fuelx",
  lines: ["FUELX_LITE", "FUELX_PRO", "FUELX_PRO_PLUS"] as const satisfies readonly FuelxLine[],
  notFoundMessage: "Can't find your motorcycle? Contact Onespot Automotive and we will check FuelX compatibility for you.",
} as const;

export type LineConfig = {
  line: ProductLine;
  /** customer-facing name */
  name: string;
  /** URL / filter value */
  key: string;
  /** hidden family product every fitment of this line belongs to (PerformanceFitment.productId) */
  familySku: string;
  familySlug: string;
  /** SKU prefix of the motorcycle-specific listings */
  listingSkuPrefix: string;
  /** fitment ref prefix, e.g. "FXL-72729" */
  refPrefix: string;
  /** V3 / V4 applies to PowerTRONIC only */
  hasGeneration: boolean;
  /** folder under "onespot/" in Cloudinary for newly uploaded photos */
  imageFolder: string;
};

export const LINES: Record<ProductLine, LineConfig> = {
  POWERTRONIC: {
    line: "POWERTRONIC", name: "PowerTRONIC ECU", key: "powertronic",
    familySku: POWERTRONIC.productSku, familySlug: POWERTRONIC.productSlug,
    listingSkuPrefix: "RD-PT-ECU-", refPrefix: "PT-", hasGeneration: true, imageFolder: "powertronic/ecu-v4",
  },
  FUELX_LITE: {
    line: "FUELX_LITE", name: "FuelX Lite", key: "lite",
    familySku: "RD-FUELX-LITE", familySlug: "race-dynamics-fuelx-lite",
    listingSkuPrefix: "RD-FXL-", refPrefix: "FXL-", hasGeneration: false, imageFolder: "fuelx/lite",
  },
  FUELX_PRO: {
    line: "FUELX_PRO", name: "FuelX Pro", key: "pro",
    familySku: "RD-FUELX-PRO", familySlug: "race-dynamics-fuelx-pro",
    listingSkuPrefix: "RD-FXP-", refPrefix: "FXP-", hasGeneration: false, imageFolder: "fuelx/pro",
  },
  FUELX_PRO_PLUS: {
    line: "FUELX_PRO_PLUS", name: "FuelX Pro+", key: "pro-plus",
    familySku: "RD-FUELX-PRO-PLUS", familySlug: "race-dynamics-fuelx-pro-plus",
    listingSkuPrefix: "RD-FXPP-", refPrefix: "FXPP-", hasGeneration: false, imageFolder: "fuelx/pro-plus",
  },
};

export const isFuelxLine = (l: string | null | undefined): l is FuelxLine => (FUELX.lines as readonly string[]).includes(l ?? "");

export function lineFromKey(key: string | null | undefined): ProductLine | null {
  return PRODUCT_LINES.find((l) => LINES[l].key === key) ?? null;
}

/** Product line of an official-store title; null for accessories, apparel and anything unknown. */
export function lineFromFamily(f: EcuFamilyKey): ProductLine | null {
  return f === "POWERTRONIC_ECU" ? "POWERTRONIC" : isFuelxLine(f) ? f : null;
}

/** Every product that must never be deleted or published through the general product screens. */
export const FAMILY_SKUS: readonly string[] = PRODUCT_LINES.map((l) => LINES[l].familySku);

/**
 * What Race Dynamics publishes about each FuelX product (powertronicecu.com product pages, read 2026-12-15), in our
 * own words and attributed. Performance percentages are left out: they are the manufacturer's in-house figures.
 */
export const FUELX_FACTS: Record<FuelxLine, { summary: string; specs: { label: string; value: string }[] } | null> = {
  FUELX_LITE: {
    summary: "Race Dynamics describes FuelX Lite as a plug-in fuel-injection optimiser with one Autotune map that adapts to the motorcycle, its modifications and riding conditions.",
    specs: [
      { label: "Product type", value: "Plug-in fuel-injection optimiser" },
      { label: "Autotune maps", value: "1" },
      { label: "Installation", value: "Plug and play (stated by the manufacturer)" },
      { label: "Protection", value: "Water and heat resistant unit and harness (stated by the manufacturer)" },
      { label: "Manufacturer warranty", value: "2 years in India (stated by the manufacturer)" },
    ],
  },
  FUELX_PRO: null, // not sold on the official store on 2026-12-15; nothing verified to state
  FUELX_PRO_PLUS: {
    summary: "Race Dynamics describes FuelX Pro+ as a plug-in fuel-injection optimiser with ten Autotune maps, selected on the move with the handlebar map switch that comes with it.",
    specs: [
      { label: "Product type", value: "Plug-in fuel-injection optimiser" },
      { label: "Autotune maps", value: "10, switchable" },
      { label: "Map switch", value: "Handlebar switch included" },
      { label: "Installation", value: "Plug and play (stated by the manufacturer)" },
      { label: "Protection", value: "Water and heat resistant unit, harness and switch (stated by the manufacturer)" },
      { label: "Manufacturer warranty", value: "2 years in India (stated by the manufacturer)" },
    ],
  },
};