"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  GEN_FILTERS,
  GEN_FILTER_LABEL,
  PRICE_FILTERS,
  PRICE_FILTER_LABEL,
  collectionHref,
  type CollectionFilters as Filters,
  type GenFilter,
  type PriceFilter,
} from "./collection";

type Option = { value: string; label: string };

type Props = {
  path: string;
  filters: Filters;
  makes: Option[];
  /** models of the selected manufacturer (empty when none is selected) */
  models: Option[];
  years: number[];
};

const selectCls =
  "h-11 w-full appearance-none rounded-md border border-line bg-ink px-3 pr-9 text-sm text-white transition-colors hover:border-white/40 focus-visible:border-brand disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Collection filters. A plain GET form (works without JavaScript; the server validates every value); with
 * JavaScript, each change navigates straight away to the clean, linkable URL.
 */
export function CollectionFilters({ path, filters, makes, models, years }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function go(next: Filters) {
    startTransition(() => router.push(collectionHref(next, path), { scroll: false }));
  }

  function read(form: HTMLFormElement): Filters {
    const fd = new FormData(form);
    const s = (k: string) => String(fd.get(k) ?? "");
    const year = Number(s("year"));
    return {
      make: s("make"),
      model: s("model"),
      year: Number.isInteger(year) && year > 0 ? year : null,
      gen: s("gen") as GenFilter | "",
      price: s("price") as PriceFilter | "",
    };
  }

  return (
    <form
      method="get"
      action={path}
      aria-label="Filter PowerTRONIC listings"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        go(read(e.currentTarget));
      }}
      onChange={(e) => {
        const form = e.currentTarget;
        const next = read(form);
        const changed = e.target instanceof HTMLSelectElement ? e.target.name : "";
        // a new manufacturer invalidates the model; a new manufacturer/model may invalidate the year
        if (changed === "make") go({ ...next, model: "", year: null });
        else if (changed === "model") go({ ...next, year: null });
        else go(next);
      }}
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end"
    >
      <Select name="make" label="Manufacturer" value={filters.make} className="col-span-2 md:col-span-1">
        <option value="">All manufacturers</option>
        {makes.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </Select>
      <Select name="model" label="Model" value={filters.model} disabled={!filters.make} className="col-span-2 md:col-span-1">
        <option value="">{filters.make ? "All models" : "Choose a manufacturer"}</option>
        {models.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </Select>
      <Select name="year" label="Model year" value={filters.year ? String(filters.year) : ""}>
        <option value="">Any year</option>
        {years.map((y) => (
          <option key={y} value={String(y)}>
            {y}
          </option>
        ))}
      </Select>
      <Select name="gen" label="ECU generation" value={filters.gen}>
        <option value="">Any generation</option>
        {GEN_FILTERS.map((g) => (
          <option key={g} value={g}>
            {GEN_FILTER_LABEL[g]}
          </option>
        ))}
      </Select>
      <Select name="price" label="Price" value={filters.price} className="col-span-2 md:col-span-1">
        <option value="">Any price</option>
        {PRICE_FILTERS.map((p) => (
          <option key={p} value={p}>
            {PRICE_FILTER_LABEL[p]}
          </option>
        ))}
      </Select>
      <Button type="submit" variant="outline-light" size="lg" className="col-span-2 md:col-span-1">
        {pending ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <SlidersHorizontal data-icon="inline-start" />}
        Apply
      </Button>
    </form>
  );
}

function Select({
  name,
  label,
  value,
  disabled,
  className,
  children,
}: {
  name: string;
  label: string;
  value: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const id = `ptc-${name}`;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">
        {label}
      </label>
      <div className="relative">
        {/* key: re-mount on navigation so the server's validated value always wins */}
        <select key={value} id={id} name={name} defaultValue={value} disabled={disabled} className={selectCls}>
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
      </div>
    </div>
  );
}
