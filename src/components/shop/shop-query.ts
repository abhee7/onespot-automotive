// Pure helpers shared by server pages and client filter controls.
import type { ProductFilters, ProductSort } from "@/types";

export type RawParams = Record<string, string | string[] | undefined>;

export type UrlState = {
  q?: string;
  category: string[];
  brand: string[];
  min?: number;
  max?: number;
  availability?: "in-stock" | "out-of-stock";
  bike?: string;
  year?: number;
  sort?: ProductSort;
  page?: number;
};

export const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "popular", label: "Most popular" },
  { value: "name", label: "Name: A to Z" },
];

const SORTS = new Set<string>(SORT_OPTIONS.map((s) => s.value));

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ? s.trim() : undefined;
}

function list(v: string | string[] | undefined): string[] {
  const raw = Array.isArray(v) ? v.join(",") : (v ?? "");
  return [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 20);
}

function num(v: string | string[] | undefined): number | undefined {
  const s = one(v);
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
}

export function parseUrlState(sp: RawParams): UrlState {
  const availability = one(sp.availability);
  const sort = one(sp.sort);
  const page = num(sp.page);
  return {
    q: one(sp.q)?.slice(0, 80),
    category: list(sp.category),
    brand: list(sp.brand),
    min: num(sp.min),
    max: num(sp.max),
    availability: availability === "in-stock" || availability === "out-of-stock" ? availability : undefined,
    bike: one(sp.bike),
    year: num(sp.year),
    sort: sort && SORTS.has(sort) ? (sort as ProductSort) : undefined,
    page: page && page > 1 ? page : undefined,
  };
}

export function toFilters(state: UrlState, perPage = 12): ProductFilters {
  return {
    q: state.q,
    category: state.category.length ? state.category : undefined,
    brand: state.brand.length ? state.brand : undefined,
    minPrice: state.min,
    maxPrice: state.max,
    availability: state.availability,
    bike: state.bike,
    year: state.bike ? state.year : undefined,
    sort: state.sort,
    page: state.page,
    perPage,
  };
}

export function toQueryString(state: UrlState): string {
  const p = new URLSearchParams();
  if (state.q) p.set("q", state.q);
  if (state.category.length) p.set("category", state.category.join(","));
  if (state.brand.length) p.set("brand", state.brand.join(","));
  if (state.min != null) p.set("min", String(state.min));
  if (state.max != null) p.set("max", String(state.max));
  if (state.availability) p.set("availability", state.availability);
  if (state.bike) p.set("bike", state.bike);
  if (state.bike && state.year) p.set("year", String(state.year));
  if (state.sort && state.sort !== "featured") p.set("sort", state.sort);
  if (state.page && state.page > 1) p.set("page", String(state.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function hrefFor(basePath: string, state: UrlState): string {
  return `${basePath}${toQueryString(state)}`;
}

/**
 * Ticks or unticks a category filter. A main category already includes its subcategories, so ticking one clears them,
 * and ticking a subcategory narrows down from its main category.
 */
export function toggleCategory(options: { slug: string; parent?: string }[], selected: string[], slug: string, on: boolean): string[] {
  const rest = selected.filter((s) => s !== slug);
  if (!on) return rest;
  const parentOf = new Map(options.map((o) => [o.slug, o.parent]));
  return [...rest.filter((s) => s !== parentOf.get(slug) && parentOf.get(s) !== slug), slug];
}

export const EMPTY_STATE: UrlState = { category: [], brand: [] };
