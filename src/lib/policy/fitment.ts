// Which products carry the electrical / ECU warning and need a compatibility confirmation at checkout.
// Pure data and functions: shared by server code (checkout) and client components (cart, checkout, product pages).
import type { FitmentDTO } from "@/types";

/** Categories whose products are electrical or electronic. Sub-categories are matched through their parent too. */
export const ELECTRICAL_CATEGORY_SLUGS = ["ecu-fuel-management", "bike-electronics", "lighting"] as const;

/** Race Dynamics parts sold here (PowerTRONIC, FuelX, map switch, quickshifter) are all electronic. */
const ELECTRICAL_SKU = /^RD-/i;

export type ProductKind = {
  sku: string;
  categorySlug: string;
  parentCategorySlug?: string | null;
  /** A motorcycle-specific PowerTRONIC or FuelX listing. */
  isPerformanceListing?: boolean;
};

export function isElectricalProduct(p: ProductKind): boolean {
  if (p.isPerformanceListing) return true;
  const slugs: readonly string[] = ELECTRICAL_CATEGORY_SLUGS;
  return slugs.includes(p.categorySlug) || (!!p.parentCategorySlug && slugs.includes(p.parentCategorySlug)) || ELECTRICAL_SKU.test(p.sku);
}

/** A fitment row as the cart needs it: enough to compare with the rider's saved motorcycle. */
export type CartFitRow = Pick<FitmentDTO, "motorcycleSlug" | "brandName" | "model" | "years" | "yearFrom" | "yearTo" | "verified">;

/**
 * What a cart line is known to fit.
 * listing: made for exactly one motorcycle (PowerTRONIC / FuelX); verified only when the fitment is officially verified.
 * list: a part with a list of motorcycles it is listed for (compared with the saved motorcycle in the browser).
 */
export type LineFitment = { kind: "listing"; motorcycle: string; verified: boolean } | { kind: "list"; rows: CartFitRow[] };

/** A line needs the checkout compatibility confirmation when it is fitment-specific or electrical. */
export function needsFitmentConfirmation(line: { fitment: LineFitment | null; electrical: boolean }): boolean {
  return line.electrical || line.fitment !== null;
}
