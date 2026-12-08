import { POWERTRONIC } from "@/lib/powertronic/constants";
import { coversYear } from "@/lib/powertronic/years";
import type { CustomerFitment, PowertronicManufacturer } from "@/services/powertronic";

// Pure helpers for the PowerTRONIC collection page (/brands/race-dynamics/powertronic). Filters live in the URL so
// every view is linkable and server-rendered. Unknown values are dropped, never guessed.

export const GEN_FILTERS = ["v3", "v4", "tbc"] as const;
export type GenFilter = (typeof GEN_FILTERS)[number];
export const PRICE_FILTERS = ["listed", "request"] as const;
export type PriceFilter = (typeof PRICE_FILTERS)[number];

export const GEN_FILTER_LABEL: Record<GenFilter, string> = { v3: "PowerTRONIC V3", v4: "PowerTRONIC V4", tbc: "To be confirmed" };
export const PRICE_FILTER_LABEL: Record<PriceFilter, string> = { listed: "Onespot price listed", request: "Price on request" };

export type CollectionFilters = {
  make: string;
  model: string;
  year: number | null;
  gen: GenFilter | "";
  price: PriceFilter | "";
};

export const EMPTY_FILTERS: CollectionFilters = { make: "", model: "", year: null, gen: "", price: "" };

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

/** Reads and validates the collection filters from search params against the catalogue. */
export function parseCollectionFilters(sp: SearchParams, manufacturers: PowertronicManufacturer[]): CollectionFilters {
  const maker = manufacturers.find((m) => m.slug === first(sp.make));
  const model = maker?.models.find((m) => m.key === first(sp.model));
  const yearRaw = first(sp.year);
  const year = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;
  const gen = first(sp.gen).toLowerCase();
  const price = first(sp.price).toLowerCase();
  return {
    make: maker?.slug ?? "",
    model: model?.key ?? "",
    year: year !== null && yearOptions(manufacturers, { make: maker?.slug ?? "", model: model?.key ?? "" }).includes(year) ? year : null,
    gen: (GEN_FILTERS as readonly string[]).includes(gen) ? (gen as GenFilter) : "",
    price: (PRICE_FILTERS as readonly string[]).includes(price) ? (price as PriceFilter) : "",
  };
}

/** Every model year present in the records of the selected manufacturer / model (all when none), newest first. */
export function yearOptions(manufacturers: PowertronicManufacturer[], f: Pick<CollectionFilters, "make" | "model">): number[] {
  const set = new Set<number>();
  for (const m of manufacturers) {
    if (f.make && m.slug !== f.make) continue;
    for (const model of m.models) {
      if (f.model && model.key !== f.model) continue;
      for (const r of model.records) for (const y of r.years) set.add(y);
    }
  }
  return [...set].sort((a, b) => b - a);
}

export function matchesRecord(r: CustomerFitment, f: CollectionFilters): boolean {
  if (f.year !== null && !coversYear(r.years, f.year)) return false;
  if (f.gen === "v3" && r.generation !== "V3") return false;
  if (f.gen === "v4" && r.generation !== "V4") return false;
  if (f.gen === "tbc" && r.generation !== null) return false;
  if (f.price === "listed" && r.listing.price === null) return false;
  if (f.price === "request" && r.listing.price !== null) return false;
  return true;
}

/** The catalogue narrowed to the filters; manufacturers and models left without records are removed. */
export function filterCollection(manufacturers: PowertronicManufacturer[], f: CollectionFilters): PowertronicManufacturer[] {
  return manufacturers
    .filter((m) => !f.make || m.slug === f.make)
    .map((m) => ({
      ...m,
      models: m.models
        .filter((model) => !f.model || model.key === f.model)
        .map((model) => ({ ...model, records: model.records.filter((r) => matchesRecord(r, f)) }))
        .filter((model) => model.records.length > 0),
    }))
    .filter((m) => m.models.length > 0);
}

export const countRecords = (manufacturers: PowertronicManufacturer[]) =>
  manufacturers.reduce((n, m) => n + m.models.reduce((k, x) => k + x.records.length, 0), 0);

export const hasActiveFilters = (f: CollectionFilters) => !!(f.make || f.model || f.year !== null || f.gen || f.price);

/** Canonical collection URL for a set of filters (empty values omitted; model only with its manufacturer). */
export function collectionHref(f: Partial<CollectionFilters> = {}, path: string = POWERTRONIC.listPath): string {
  const p = new URLSearchParams();
  if (f.make) p.set("make", f.make);
  if (f.make && f.model) p.set("model", f.model);
  if (f.year) p.set("year", String(f.year));
  if (f.gen) p.set("gen", f.gen);
  if (f.price) p.set("price", f.price);
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}
