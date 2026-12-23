"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useReturnFocus } from "@/components/shared/use-return-focus";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MotorcycleOption } from "@/types";
import { activeFilterCount, useShopNav } from "./shop-nav";
import { toggleCategory } from "./shop-query";
import { ActiveFilters } from "./shop-toolbar";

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

/** Collapsible filter group. Native <details>, so it works before the page's JavaScript has loaded. */
function Group({ title, summary, children }: { title: string; summary?: string; children: React.ReactNode }) {
  return (
    <details open className="group/filter border-t border-line first:border-t-0 lg:first:border-t">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg [&::-webkit-details-marker]:hidden">
        <span className="type-h4">{title}</span>
        {summary && <span className="min-w-0 truncate text-[0.8125rem] text-brand">{summary}</span>}
        <ChevronDown className="ml-auto size-4 shrink-0 text-text-muted transition-transform group-open/filter:rotate-180" aria-hidden="true" />
      </summary>
      <div role="group" aria-label={title} className="pb-6">
        {children}
      </div>
    </details>
  );
}

const rowLabel = "flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-3 text-[0.9375rem] font-normal leading-snug transition-colors hover:text-white lg:min-h-9";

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
    <div className={cn("flex items-center gap-3", nested && "ml-2 border-l border-line pl-4")}>
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="size-5 border-line-strong" />
      <Label htmlFor={id} className={cn(rowLabel, checked ? "text-white" : "text-white/80")}>
        <span>{label}</span>
        <span className="text-[0.8125rem] tabular-nums text-text-muted">{count}</span>
      </Label>
    </div>
  );
}

function toggle(list: string[], slug: string, on: boolean) {
  return on ? [...list, slug] : list.filter((s) => s !== slug);
}

/** Product search above the results. Updates the URL shortly after typing stops, or at once on Enter. */
export function ShopSearch({ className }: { className?: string }) {
  const { state, navigate } = useShopNav();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // the delayed search must build on the filters as they are when it fires, not when the key was pressed
  const latest = useRef(navigate);
  useEffect(() => {
    latest.current = navigate;
  }, [navigate]);

  // follow the URL (clear all, chip removed, back button, header search) unless the shopper is typing here
  const q = state.q ?? "";
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = q;
  }, [q]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function run(value: string, delay: number) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current({ q: value.trim() || undefined }), delay);
  }

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(e) => {
        e.preventDefault();
        run(input.current?.value ?? "", 0);
      }}
    >
      <Label htmlFor="shop-q" className="sr-only">
        Search products
      </Label>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden="true" />
      <Input
        ref={input}
        id="shop-q"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        defaultValue={q}
        onChange={(e) => run(e.target.value, 400)}
        placeholder="Search by part, brand or SKU"
        className="h-12 pl-11 text-base"
      />
    </form>
  );
}

function PriceFields({ bounds, idPrefix }: { bounds: { min: number; max: number }; idPrefix: string }) {
  const { state, navigate, resetToken } = useShopNav();
  const form = useRef<HTMLFormElement>(null);
  const { min, max } = state;

  // follow the URL (back button) unless the shopper is editing these fields
  useEffect(() => {
    if (!form.current || form.current.contains(document.activeElement)) return;
    for (const [name, value] of [["min", min], ["max", max]] as const) {
      const field = form.current.elements.namedItem(name);
      if (field instanceof HTMLInputElement) field.value = value != null ? String(value) : "";
    }
  }, [min, max]);

  return (
    <form
      ref={form}
      key={`price-${resetToken}`}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const min = Number(fd.get("min"));
        const max = Number(fd.get("max"));
        const next = { min: fd.get("min") && min >= 0 ? min : undefined, max: fd.get("max") && max > 0 ? max : undefined };
        if (next.min !== state.min || next.max !== state.max) navigate(next);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.requestSubmit();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        {(["min", "max"] as const).map((k) => (
          <div key={k}>
            <Label htmlFor={`${idPrefix}-${k}`} className="mb-2 block text-[0.8125rem] font-normal text-text-muted">
              {k === "min" ? "From (₹)" : "To (₹)"}
            </Label>
            <Input
              id={`${idPrefix}-${k}`}
              name={k}
              type="number"
              inputMode="numeric"
              min={0}
              defaultValue={state[k] ?? ""}
              placeholder={String(bounds[k])}
              className="text-base tabular-nums lg:text-sm"
            />
          </div>
        ))}
      </div>
      <Button type="submit" variant="surface" size="lg" className="mt-3 w-full">
        Apply price
      </Button>
      <p className="mt-3 text-[0.8125rem] leading-5 text-text-muted">
        Prices run from {formatINR(bounds.min)} to {formatINR(bounds.max)}.
      </p>
    </form>
  );
}

function BikeFields({ bikes, idPrefix }: { bikes: MotorcycleOption[]; idPrefix: string }) {
  const { state, navigate } = useShopNav();
  const makeOfBike = bikes.find((b) => b.models.some((m) => m.slug === state.bike))?.make;
  const [pickedMake, setPickedMake] = useState<string | undefined>(undefined);
  const make = pickedMake ?? makeOfBike;
  const models = bikes.find((b) => b.make === make)?.models ?? [];
  const model = models.find((m) => m.slug === state.bike);
  const lastYear = model ? Math.max(model.yearFrom, model.yearTo ?? new Date().getFullYear()) : 0;
  const years = model ? Array.from({ length: lastYear - model.yearFrom + 1 }, (_, i) => lastYear - i) : [];

  // The selected text is passed to SelectValue so it is already in the server's HTML; Radix fills it in only after hydration.
  return (
    <div className="space-y-3">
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
        <SelectTrigger id={`${idPrefix}-make`} className="w-full px-3.5">
          <SelectValue>{make ?? "Any motorcycle"}</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-80">
          <SelectItem value="none">Any motorcycle</SelectItem>
          {bikes.map((b) => (
            <SelectItem key={b.make} value={b.make}>
              {b.make}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Label htmlFor={`${idPrefix}-model`} className="sr-only">
        Motorcycle model
      </Label>
      <Select
        value={state.bike ?? "none"}
        disabled={!make}
        onValueChange={(v) => navigate({ bike: v === "none" ? undefined : v, year: undefined })}
      >
        <SelectTrigger id={`${idPrefix}-model`} className="w-full px-3.5">
          <SelectValue>{model?.model ?? (make ? "All models" : "Pick a brand first")}</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-80">
          <SelectItem value="none">All models</SelectItem>
          {models.map((m) => (
            <SelectItem key={m.slug} value={m.slug}>
              {m.model}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {model && (
        <>
          <Label htmlFor={`${idPrefix}-year`} className="sr-only">
            Model year
          </Label>
          <Select value={state.year ? String(state.year) : "any"} onValueChange={(v) => navigate({ year: v === "any" ? undefined : Number(v) })}>
            <SelectTrigger id={`${idPrefix}-year`} className="w-full px-3.5">
              <SelectValue>{state.year ? String(state.year) : "Any year"}</SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              <SelectItem value="any">Any year</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}
      <p className="text-[0.8125rem] leading-5 text-text-muted">Always confirm fitment with Onespot before ordering.</p>
    </div>
  );
}

export function FilterPanel({ categories, brands, bikes, priceBounds, hideCategories, hideBike, idPrefix }: FilterPanelProps) {
  const { state, navigate } = useShopNav();
  const picked = (n: number) => (n > 0 ? `${n} selected` : undefined);

  return (
    <div>
      {!hideCategories && categories.length > 0 && (
        <Group title="Category" summary={picked(state.category.length)}>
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

      {!hideBike && (
        <Group title="Motorcycle" summary={state.bike ? "1 selected" : undefined}>
          <BikeFields bikes={bikes} idPrefix={idPrefix} />
        </Group>
      )}

      {brands.length > 0 && (
        <Group title="Brand" summary={picked(state.brand.length)}>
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
      )}

      <Group title="Price" summary={state.min != null || state.max != null ? "Set" : undefined}>
        <PriceFields bounds={priceBounds} idPrefix={idPrefix} />
      </Group>

      <Group title="Availability">
        <RadioGroup
          aria-label="Availability"
          value={state.availability ?? "all"}
          onValueChange={(v) => navigate({ availability: v === "all" ? undefined : (v as "in-stock" | "out-of-stock") })}
          className="gap-0"
        >
          {[
            { v: "all", l: "All products" },
            { v: "in-stock", l: "In stock" },
            { v: "out-of-stock", l: "Out of stock" },
          ].map((o) => (
            <div key={o.v} className="flex items-center gap-3">
              <RadioGroupItem value={o.v} id={`${idPrefix}-av-${o.v}`} className="border-line-strong" />
              <Label htmlFor={`${idPrefix}-av-${o.v}`} className={cn(rowLabel, "text-white/80")}>
                {o.l}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </Group>
    </div>
  );
}

/** Below the desktop breakpoint the same filters open in a sheet from the bottom of the screen. */
export function MobileFilters({
  total,
  className,
  ...panel
}: Omit<FilterPanelProps, "idPrefix"> & { total: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const { state, pending, clearAll } = useShopNav();
  const returnFocus = useReturnFocus();
  const active = activeFilterCount(state, panel.hideBike);

  return (
    <>
      <Button type="button" variant="surface" size="lg" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <SlidersHorizontal data-icon="inline-start" />
        Filters
        {active > 0 && (
          <span className="flex size-5 items-center justify-center rounded-full bg-brand text-xs tabular-nums text-ink">
            {active}
            <span className="sr-only"> active</span>
          </span>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          {...returnFocus}
          side="bottom"
          showCloseButton={false}
          className="gap-0 overflow-hidden rounded-t-panel border-line-strong bg-ink-2 p-0 data-[side=bottom]:h-[88dvh] sm:mx-auto sm:max-w-xl sm:border-x"
        >
          <div className="flex items-center justify-between border-b border-line py-2 pl-5 pr-2">
            <SheetTitle className="type-h3 normal-case tracking-tight">Filters</SheetTitle>
            <SheetDescription className="sr-only">Changes apply to the product list straight away.</SheetDescription>
            <SheetClose asChild>
              <Button type="button" variant="ghost" size="icon-touch" aria-label="Close filters">
                <X />
              </Button>
            </SheetClose>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
            <ActiveFilters
              categories={panel.categories}
              brands={panel.brands}
              bikes={panel.bikes}
              className="border-b border-line py-4"
            />
            <FilterPanel {...panel} idPrefix="m" />
          </div>
          <div className="flex gap-3 border-t border-line bg-ink-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button type="button" variant="ghost" size="lg" disabled={active === 0} onClick={clearAll}>
              Clear all
            </Button>
            <Button type="button" variant="brand" size="lg" className="flex-1 tabular-nums" onClick={() => setOpen(false)}>
              {pending ? "Updating…" : total === 0 ? "No products match" : `Show ${total} ${total === 1 ? "product" : "products"}`}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
