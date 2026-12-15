// FuelX compatibility for customers. Pure and client-safe: the selector, the collection page and the tests share it.
// A FuelX answer comes only from FuelX records; PowerTRONIC compatibility is never consulted.
import { FUELX, LINES, lineFromKey, type FuelxLine } from "./families";

export type CompatState = "verified" | "confirm" | "unsupported";

export const COMPAT_LABEL: Record<CompatState, string> = {
  verified: "Officially verified compatible",
  confirm: "Compatibility needs confirmation",
  unsupported: "Not currently supported",
};

/** One FuelX record as a customer may see it. Serialisable. Admin notes and store prices never reach this type. */
export type FuelxEntry = {
  id: string;
  line: FuelxLine;
  maker: { name: string; slug: string };
  model: string;
  modelKey: string;
  /** sensor / market configuration exactly as published, e.g. "Three O2 Sensor" */
  configuration: string | null;
  yearLabel: string;
  years: number[];
  state: CompatState;
  listing: { name: string; href: string | null; price: number | null };
};

export function entryState(status: string): CompatState {
  if (status === "OFFICIALLY_VERIFIED") return "verified";
  return status === "NOT_CURRENTLY_SUPPORTED" || status === "DISCONTINUED" ? "unsupported" : "confirm";
}

/** Selector value for "my motorcycle has none of the listed configurations". */
export const STANDARD_CONFIG = "standard";
export const configKey = (c: string | null) => (c ? c.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") : STANDARD_CONFIG);

export type CompatQuery = {
  /** null = the customer does not know the year, or it is not in the list */
  year: number | null;
  /** configKey() value; null = the customer is not sure */
  config: string | null;
};
export type CompatAnswer = { line: FuelxLine; state: CompatState; reason: string; matches: FuelxEntry[] };

/** Answers one product line for one model. `entries` must already be narrowed to that manufacturer and model. */
export function resolveLine(entries: readonly FuelxEntry[], line: FuelxLine, q: CompatQuery): CompatAnswer {
  const name = LINES[line].name;
  const rows = entries.filter((e) => e.line === line && e.state !== "unsupported");
  const answer = (state: CompatState, reason: string, matches: FuelxEntry[] = []): CompatAnswer => ({ line, state, reason, matches });

  if (!rows.length) return answer("unsupported", `Race Dynamics does not currently list ${name} for this motorcycle.`);
  if (q.year === null) return answer("confirm", `${name} is listed for some years of this motorcycle. Tell us your model year and we will confirm it.`, rows);

  const covering = rows.filter((e) => e.years.includes(q.year as number));
  if (!covering.length) {
    const undated = rows.filter((e) => e.years.length === 0);
    return undated.length
      ? answer("confirm", `${name} is listed for this motorcycle without model years, so we need to confirm your ${q.year} bike.`, undated)
      : answer("unsupported", `Race Dynamics does not currently list ${name} for the ${q.year} model year.`);
  }

  const configs = new Set(covering.map((e) => configKey(e.configuration)));
  if (q.config === null && (configs.size > 1 || !configs.has(STANDARD_CONFIG))) {
    return answer("confirm", "Different versions of this motorcycle use different kits. Check the configuration of your bike, or ask us.", covering);
  }
  const exact = q.config === null ? covering : covering.filter((e) => configKey(e.configuration) === q.config);
  if (!exact.length) return answer("confirm", `${name} is listed for this year, but not for the configuration you selected. We will confirm it with you.`, covering);
  if (exact.some((e) => e.state !== "verified")) return answer("confirm", "This record has not been confirmed with Race Dynamics yet. We will confirm it before you order.", exact);
  return answer("verified", "Listed by Race Dynamics for this motorcycle. We still check your exact bike before we supply it.", exact);
}

/** Lines shown to customers: FuelX Pro appears only if it has a visible record (it left the official store). */
export const visibleLines = (entries: readonly FuelxEntry[]): FuelxLine[] => FUELX.lines.filter((l) => entries.some((e) => e.line === l));

// ── collection page filters (URL parameters; unknown values are dropped) ──
export type FuelxFilters = { line: FuelxLine | ""; make: string; model: string; year: number | null; state: "verified" | "confirm" | ""; price: "listed" | "request" | ""; page: number };
export const PER_PAGE = 24;

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

export function parseFuelxFilters(sp: SearchParams, entries: readonly FuelxEntry[]): FuelxFilters {
  const line = lineFromKey(first(sp.line));
  const make = entries.some((e) => e.maker.slug === first(sp.make)) ? first(sp.make) : "";
  const model = make && entries.some((e) => e.maker.slug === make && e.modelKey === first(sp.model)) ? first(sp.model) : "";
  const year = /^\d{4}$/.test(first(sp.year)) ? Number(first(sp.year)) : null;
  const state = first(sp.state);
  const price = first(sp.price);
  const page = Number(first(sp.page));
  return {
    line: line && line !== "POWERTRONIC" ? line : "",
    make,
    model,
    year: year !== null && entries.some((e) => (!make || e.maker.slug === make) && (!model || e.modelKey === model) && e.years.includes(year)) ? year : null,
    state: state === "verified" || state === "confirm" ? state : "",
    price: price === "listed" || price === "request" ? price : "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function filterFuelx<T extends FuelxEntry>(entries: readonly T[], f: FuelxFilters): T[] {
  return entries.filter(
    (e) =>
      (!f.line || e.line === f.line) &&
      (!f.make || e.maker.slug === f.make) &&
      (!f.model || e.modelKey === f.model) &&
      (f.year === null || e.years.includes(f.year)) &&
      (!f.state || e.state === f.state) &&
      (!f.price || (f.price === "listed") === (e.listing.price !== null)),
  );
}

export function fuelxHref(f: Partial<FuelxFilters> = {}): string {
  const p = new URLSearchParams();
  if (f.line) p.set("line", LINES[f.line].key);
  if (f.make) p.set("make", f.make);
  if (f.make && f.model) p.set("model", f.model);
  if (f.year) p.set("year", String(f.year));
  if (f.state) p.set("state", f.state);
  if (f.price) p.set("price", f.price);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const qs = p.toString();
  return qs ? `${FUELX.listPath}?${qs}` : FUELX.listPath;
}