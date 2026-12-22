"use client";

import { useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MotorcycleOption } from "@/types";
import { useShopNav } from "./shop-nav";
import { toggleCategory } from "./shop-query";

/** `parent` is the slug of the main category when the option is a subcategory. */
export type FilterOption = { slug: string; name: string; productCount: number; parent?: string };

export type FilterPanelProps = {
  categories: FilterOption[];
  brands: FilterOption[];
  bikes: MotorcycleOption[];
  priceBounds: { min: number; max: number };
  hideCategories?: boolean;
  hideBike?: boolean;
  idPrefix: string;
};

const fieldClass = "h-10 rounded-md border-line bg-surface text-sm";

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-line py-6 first:border-t-0 first:pt-0">
      <legend className="float-left mb-4 w-full font-heading text-xs font-semibold uppercase tracking-[0.18em]">{title}</legend>
      <div className="clear-both space-y-1">{children}</div>
      {note && <p className="mt-3 text-[11px] leading-relaxed text-text-muted">{note}</p>}
    </fieldset>
  );
}

function CheckRow({
  id,
  label,
  count,
  checked,
  onChange,
  nested,
}: {
  id: string;
  label: string;
  count: number;
  checked: boolean;
  onChange: (v: boolean) => void;
  nested?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-3 py-1.5", nested && "ml-2 border-l border-line pl-4")}>
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="flex flex-1 cursor-pointer items-center justify-between gap-2 text-sm font-normal">
        <span>{label}</span>
        <span className="text-xs tabular-nums text-text-muted">{count}</span>
      </Label>
    </div>
  );
}

function toggle(list: string[], slug: string, on: boolean) {
  return on ? [...list, slug] : list.filter((s) => s !== slug);
}

export function FilterPanel({ categories, brands, bikes, priceBounds, hideCategories, hideBike, idPrefix }: FilterPanelProps) {
  const { state, navigate, resetToken } = useShopNav();
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // search (debounced)
  function onSearch(v: string) {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => navigate({ q: v.trim() || undefined }), 400);
  }

  // bike (make -> model)
  const makeOfBike = bikes.find((b) => b.models.some((m) => m.slug === state.bike))?.make;
  const [pickedMake, setPickedMake] = useState<string | undefined>(undefined);
  const make = pickedMake ?? makeOfBike;
  const models = bikes.find((b) => b.make === make)?.models ?? [];
  const bikeModel = models.find((m) => m.slug === state.bike);
  const bikeYears = bikeModel
    ? Array.from({ length: Math.max(bikeModel.yearFrom, bikeModel.yearTo ?? new Date().getFullYear()) - bikeModel.yearFrom + 1 }, (_, i) => Math.max(bikeModel.yearFrom, bikeModel.yearTo ?? new Date().getFullYear()) - i)
    : [];

  return (
    <div className="space-y-0">
      <Group title="Search">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
          <Label htmlFor={`${idPrefix}-q`} className="sr-only">
            Search products
          </Label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          <Input
            key={`q-${resetToken}`}
            id={`${idPrefix}-q`}
            type="search"
            defaultValue={state.q ?? ""}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search gear, brands, SKU"
            className={cn(fieldClass, "pl-9")}
          />
        </form>
      </Group>

      {!hideCategories && (
        <Group title="Categories">
          {categories.map((c) => (
            <CheckRow
              key={c.slug}
              id={`${idPrefix}-cat-${c.slug}`}
              label={c.name}
              count={c.productCount}
              checked={state.category.includes(c.slug)}
              onChange={(on) => navigate({ category: toggleCategory(categories, state.category, c.slug, on) })}
              nested={!!c.parent}
            />
          ))}
        </Group>
      )}

      <Group title="Brands">
        {brands.map((b) => (
          <CheckRow
            key={b.slug}
            id={`${idPrefix}-brand-${b.slug}`}
            label={b.name}
            count={b.productCount}
            checked={state.brand.includes(b.slug)}
            onChange={(on) => navigate({ brand: toggle(state.brand, b.slug, on) })}
          />
        ))}
      </Group>

      <Group title="Price" note={`Range ${formatINR(priceBounds.min)} to ${formatINR(priceBounds.max)}. Press Enter or tab out to apply.`}>
        <form
          key={`price-${resetToken}`}
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const min = Number(fd.get("min"));
            const max = Number(fd.get("max"));
            navigate({ min: fd.get("min") && min >= 0 ? min : undefined, max: fd.get("max") && max > 0 ? max : undefined });
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.requestSubmit();
          }}
        >
          <div className="flex-1">
            <Label htmlFor={`${idPrefix}-min`} className="sr-only">
              Minimum price in rupees
            </Label>
            <Input
              id={`${idPrefix}-min`}
              name="min"
              type="number"
              inputMode="numeric"
              min={0}
              defaultValue={state.min ?? ""}
              placeholder={String(priceBounds.min)}
              className={cn(fieldClass, "tabular-nums")}
            />
          </div>
          <span className="text-text-muted" aria-hidden="true">
            –
          </span>
          <div className="flex-1">
            <Label htmlFor={`${idPrefix}-max`} className="sr-only">
              Maximum price in rupees
            </Label>
            <Input
              id={`${idPrefix}-max`}
              name="max"
              type="number"
              inputMode="numeric"
              min={0}
              defaultValue={state.max ?? ""}
              placeholder={String(priceBounds.max)}
              className={cn(fieldClass, "tabular-nums")}
            />
          </div>
          <button type="submit" className="sr-only">
            Apply price
          </button>
        </form>
      </Group>

      <Group title="Availability">
        <RadioGroup
          value={state.availability ?? "all"}
          onValueChange={(v) => navigate({ availability: v === "all" ? undefined : (v as "in-stock" | "out-of-stock") })}
          className="gap-1"
        >
          {[
            { v: "all", l: "All" },
            { v: "in-stock", l: "In stock" },
            { v: "out-of-stock", l: "Out of stock" },
          ].map((o) => (
            <div key={o.v} className="flex items-center gap-3 py-1.5">
              <RadioGroupItem value={o.v} id={`${idPrefix}-av-${o.v}`} />
              <Label htmlFor={`${idPrefix}-av-${o.v}`} className="flex-1 cursor-pointer text-sm font-normal">
                {o.l}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </Group>

      {!hideBike && <Group title="Fits my bike" note="Always confirm fitment with Onespot before ordering.">
        <div className="space-y-3">
          <div>
            <Label htmlFor={`${idPrefix}-make`} className="sr-only">
              Motorcycle brand
            </Label>
            <Select
              value={make ?? "none"}
              onValueChange={(v) => {
                setPickedMake(v === "none" ? undefined : v);
                if (state.bike) navigate({ bike: undefined, year: undefined });
              }}
            >
              <SelectTrigger id={`${idPrefix}-make`} className={cn(fieldClass, "w-full")}>
                <SelectValue placeholder="Brand" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Any bike</SelectItem>
                {bikes.map((b) => (
                  <SelectItem key={b.make} value={b.make}>
                    {b.make}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-model`} className="sr-only">
              Motorcycle model
            </Label>
            <Select
              value={state.bike ?? "none"}
              disabled={!make}
              onValueChange={(v) => navigate({ bike: v === "none" ? undefined : v, year: undefined })}
            >
              <SelectTrigger id={`${idPrefix}-model`} className={cn(fieldClass, "w-full")}>
                <SelectValue placeholder="Model" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">All models</SelectItem>
                {models.map((m) => (
                  <SelectItem key={m.slug} value={m.slug}>
                    {m.model}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {state.bike && (
            <div>
              <Label htmlFor={`${idPrefix}-year`} className="sr-only">
                Model year
              </Label>
              <Select
                value={state.year ? String(state.year) : "any"}
                onValueChange={(v) => navigate({ year: v === "any" ? undefined : Number(v) })}
              >
                <SelectTrigger id={`${idPrefix}-year`} className={cn(fieldClass, "w-full")}>
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="any">Any year</SelectItem>
                  {bikeYears.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </Group>}
    </div>
  );
}

export function MobileFilters({ total, ...panel }: Omit<FilterPanelProps, "idPrefix"> & { total: number }) {
  const [open, setOpen] = useState(false);
  const { state, clearAll } = useShopNav();
  const active =
    state.category.length +
    state.brand.length +
    (state.q ? 1 : 0) +
    (state.min != null ? 1 : 0) +
    (state.max != null ? 1 : 0) +
    (state.availability ? 1 : 0) +
    (state.bike && !panel.hideBike ? 1 : 0);

  return (
    <>
      <Button type="button" variant="outline" size="lg" className="rounded-md border-line lg:hidden" onClick={() => setOpen(true)}>
        <SlidersHorizontal data-icon="inline-start" />
        Filters{active > 0 && <span className="text-brand"> ({active})</span>}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="gap-0 border-line bg-ink p-0">
          <SheetHeader className="border-b border-line p-5">
            <SheetTitle className="font-heading uppercase tracking-tight">Filters</SheetTitle>
            <SheetDescription className="sr-only">Filter the product list</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-6">
            <FilterPanel {...panel} idPrefix="m" />
          </div>
          <SheetFooter className="flex-row gap-3 border-t border-line p-4">
            <Button type="button" variant="outline" size="lg" className="rounded-md border-line" onClick={clearAll}>
              <X data-icon="inline-start" />
              Clear
            </Button>
            <Button type="button" variant="brand" size="lg" className="flex-1" onClick={() => setOpen(false)}>
              Show {total} {total === 1 ? "result" : "results"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
