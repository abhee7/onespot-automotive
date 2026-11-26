"use client";

import { X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/format";
import type { MotorcycleOption, ProductSort } from "@/types";
import { useShopNav } from "./shop-nav";
import { SORT_OPTIONS } from "./shop-query";
import type { FilterOption } from "./shop-filters";

export function SortSelect() {
  const { state, navigate } = useShopNav();
  return (
    <div className="flex items-center gap-3">
      <Label htmlFor="shop-sort" className="hidden font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted sm:block">
        Sort by
      </Label>
      <Select value={state.sort ?? "featured"} onValueChange={(v) => navigate({ sort: v as ProductSort })}>
        <SelectTrigger id="shop-sort" aria-label="Sort products" className="h-11 w-[11.5rem] rounded-md border-line bg-surface text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SORT_OPTIONS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

type Chip = { key: string; label: string; remove: () => void };

export function ActiveFilters({
  categories,
  brands,
  bikes,
  hideCategories,
}: {
  categories: FilterOption[];
  brands: FilterOption[];
  bikes: MotorcycleOption[];
  hideCategories?: boolean;
}) {
  const { state, navigate, clearAll } = useShopNav();
  const chips: Chip[] = [];

  if (state.q) chips.push({ key: "q", label: `Search: “${state.q}”`, remove: () => navigate({ q: undefined }) });
  if (!hideCategories)
    for (const slug of state.category) {
      const name = categories.find((c) => c.slug === slug)?.name ?? slug;
      chips.push({ key: `c-${slug}`, label: name, remove: () => navigate({ category: state.category.filter((s) => s !== slug) }) });
    }
  for (const slug of state.brand) {
    const name = brands.find((b) => b.slug === slug)?.name ?? slug;
    chips.push({ key: `b-${slug}`, label: name, remove: () => navigate({ brand: state.brand.filter((s) => s !== slug) }) });
  }
  if (state.min != null) chips.push({ key: "min", label: `From ${formatINR(state.min)}`, remove: () => navigate({ min: undefined }) });
  if (state.max != null) chips.push({ key: "max", label: `Up to ${formatINR(state.max)}`, remove: () => navigate({ max: undefined }) });
  if (state.availability)
    chips.push({
      key: "av",
      label: state.availability === "in-stock" ? "In stock" : "Out of stock",
      remove: () => navigate({ availability: undefined }),
    });
  if (state.bike) {
    const bike = bikes.flatMap((b) => b.models.map((m) => ({ ...m, make: b.make }))).find((m) => m.slug === state.bike);
    chips.push({
      key: "bike",
      label: bike ? `Fits ${bike.make} ${bike.model}${state.year ? ` (${state.year})` : ""}` : "Fits my bike",
      remove: () => navigate({ bike: undefined, year: undefined }),
    });
  }

  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters" role="group">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.remove}
          className="group inline-flex h-8 items-center gap-2 rounded-sm border border-line bg-surface px-2.5 text-xs transition-colors hover:border-brand"
          aria-label={`Remove filter: ${c.label}`}
        >
          {c.label}
          <X className="size-3 text-text-muted transition-colors group-hover:text-brand" aria-hidden="true" />
        </button>
      ))}
      <button
        type="button"
        onClick={clearAll}
        className="ml-1 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted underline-offset-4 transition-colors hover:text-brand hover:underline"
      >
        Clear all
      </button>
    </div>
  );
}

/** Single-select category chips with counts (shop-by-bike listing). */
export function CategoryChips({ facets }: { facets: { slug: string; name: string; count: number }[] }) {
  const { state, navigate } = useShopNav();
  const selected = state.category[0];
  const chip = "inline-flex h-9 items-center gap-2 rounded-sm border px-3 font-heading text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors";
  return (
    <div role="group" aria-label="Filter by category" className="mb-6 flex flex-wrap gap-2">
      <button
        type="button"
        aria-pressed={!selected}
        onClick={() => navigate({ category: [] })}
        className={`${chip} ${!selected ? "border-brand bg-brand text-ink" : "border-line hover:border-white"}`}
      >
        All
      </button>
      {facets.map((f) => (
        <button
          key={f.slug}
          type="button"
          aria-pressed={selected === f.slug}
          onClick={() => navigate({ category: selected === f.slug ? [] : [f.slug] })}
          className={`${chip} ${selected === f.slug ? "border-brand bg-brand text-ink" : "border-line hover:border-white"}`}
        >
          {f.name}
          <span className="tabular-nums opacity-70">{f.count}</span>
        </button>
      ))}
    </div>
  );
}

export function ClearFiltersButton() {
  const { clearAll } = useShopNav();
  return (
    <button
      type="button"
      onClick={clearAll}
      className="mt-6 inline-flex h-11 items-center rounded-md bg-brand px-5 font-heading text-sm font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-brand-hover"
    >
      Clear filters
    </button>
  );
}
