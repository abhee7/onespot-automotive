// Matches official FuelX listings with the rows of the printed price list. Pure; used by scripts/race-dynamics/apply-price-list.ts.
// A price is only taken when make, model, years and sensor count agree. Nothing is estimated: no row, no price.
export type PriceListRow = {
  page: number;
  make: string;
  model: string;
  yearsPrinted: string;
  years: number[];
  o2Sensors: number | null;
  mrpLite: number | null;
  mrpProPlus: number | null;
  /** names the official store uses for the printed model */
  listingModels: string[];
};
export type PricedListing = { line: "FUELX_LITE" | "FUELX_PRO_PLUS"; make: string; model: string; variant: string | null; years: number[]; storePrice: number | null };
export type PriceMatch =
  | { kind: "match"; price: number; row: PriceListRow; /** several rows fitted; the official store price showed which one */ byStorePrice: boolean }
  | { kind: "unclear"; prices: number[]; rows: PriceListRow[] }
  | { kind: "none" };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function sensorCount(variant: string | null): number | null {
  const v = variant ?? "";
  if (/\bsingle\b/i.test(v)) return 1;
  if (/\b(two|dual)\b/i.test(v)) return 2;
  if (/\bthree\b/i.test(v)) return 3;
  if (/\bfour\b/i.test(v)) return 4;
  return null;
}

export function matchPrice(l: PricedListing, rows: PriceListRow[]): PriceMatch {
  const sensors = sensorCount(l.variant);
  const priceOf = (r: PriceListRow) => (l.line === "FUELX_LITE" ? r.mrpLite : r.mrpProPlus);
  let hits = rows.filter(
    (r) =>
      norm(r.make) === norm(l.make) &&
      r.listingModels.some((m) => norm(m) === norm(l.model)) &&
      r.years.some((y) => l.years.includes(y)) &&
      (r.o2Sensors === null || sensors === null || r.o2Sensors === sensors) &&
      priceOf(r) !== null,
  );
  if (sensors !== null && hits.some((r) => r.o2Sensors === sensors)) hits = hits.filter((r) => r.o2Sensors === sensors);
  if (!hits.length) return { kind: "none" };
  const prices = [...new Set(hits.map((r) => priceOf(r) as number))];
  if (prices.length === 1) return { kind: "match", price: prices[0], row: hits[0], byStorePrice: false };
  const same = hits.find((r) => priceOf(r) === l.storePrice);
  return same ? { kind: "match", price: priceOf(same) as number, row: same, byStorePrice: true } : { kind: "unclear", prices, rows: hits };
}