"use client";

import { X } from "lucide-react";
import { chipClass } from "@/components/shared/chip";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MotorcycleOption, ProductSort } from "@/types";
import type { FilterOption } from "./shop-filters";
import { useShopNav } from "./shop-nav";
import { SORT_OPTIONS } from "./shop-query";

export function SortSelect({ className }: { className?: string }) {
  const { state, navigate } = useShopNav();
  const value = state.sort ?? "featured";
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Label htmlFor="shop-sort" className="hidden whitespace-nowrap text-sm font-normal text-text-muted lg:block">
        Sort by
      </Label>
      <Select value={value} onValueChange={(v) => navigate({ sort: v as ProductSort })}>
        <SelectTrigger id="shop-sort" aria-label="Sort products" className="w-full px-3.5 lg:w-48">
          {/* Radix fills the value in only after hydration; passing the text puts it in the server's HTML */}
          <SelectValue>{SORT_OPTIONS.find((o) => o.value === value)?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" align="end">
          {SORT_OPTIONS.map((o) => (
            <SelectItem key={o.value} value={o.value} className="min-h-10">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

type ActiveChip = { key: string; label: string; remove: () => void };

export function ActiveFilters({
  categories,
  brands,
  bikes,
  className,
}: {
  categories: FilterOption[];
  brands: FilterOption[];
  bikes: MotorcycleOption[];
  className?: string;
}) {
  const { state, navigate, clearAll } = useShopNav();
  const chips: ActiveChip[] = [];

  if (state.q) chips.push({ key: "q", label: `Search: “${state.q}”`, remove: () => navigate({ q: undefined }) });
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
      // "Listed for", not "Fits": the result can include fitment that Onespot has not verified yet
      label: bike ? `Listed for ${bike.make} ${bike.model}${state.year ? ` (${state.year})` : ""}` : "Listed for your motorcycle",
      remove: () => navigate({ bike: undefined, year: undefined }),
    });
  }

  if (chips.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)} aria-label="Active filters" role="group">
      {chips.map((c) => (
        <button key={c.key} type="button" onClick={c.remove} className={cn(chipClass({ active: true }), "group max-w-full")} aria-label={`Remove filter: ${c.label}`}>
          <span className="truncate">{c.label}</span>
          <X className="size-3.5 shrink-0 text-text-muted transition-colors group-hover:text-brand" aria-hidden="true" />
        </button>
      ))}
      <Button type="button" variant="ghost" size="lg" className="px-3 text-text-muted" onClick={clearAll}>
        Clear all
      </Button>
    </div>
  );
}

/** Single-select category chips with counts (shop-by-bike listing). One scrolling row on phones. */
export function CategoryChips({ facets }: { facets: { slug: string; name: string; count: number }[] }) {
  const { state, navigate } = useShopNav();
  const selected = state.category[0];
  return (
    <div role="group" aria-label="Filter by category" className="scrollbar-none -mx-5 mb-6 flex gap-2 overflow-x-auto px-5 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
      <button type="button" aria-pressed={!selected} onClick={() => navigate({ category: [] })} className={cn(chipClass({ active: !selected }), "shrink-0")}>
        All
      </button>
      {facets.map((f) => (
        <button
          key={f.slug}
          type="button"
          aria-pressed={selected === f.slug}
          onClick={() => navigate({ category: selected === f.slug ? [] : [f.slug] })}
          className={cn(chipClass({ active: selected === f.slug }), "shrink-0")}
        >
          {f.name}
          <span className={cn("text-[0.8125rem] tabular-nums", selected === f.slug ? "text-brand" : "text-text-muted")}>{f.count}</span>
        </button>
      ))}
    </div>
  );
}

export function ClearFiltersButton() {
  const { clearAll } = useShopNav();
  return (
    <Button type="button" variant="brand" size="lg" onClick={clearAll}>
      Clear all filters
    </Button>
  );
}
