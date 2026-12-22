"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FilterField = { name: string; label: string; value: string; empty: string; disabled?: boolean; options: { value: string; label: string }[]; wide?: boolean };

/** GET form (works without JavaScript; the server validates every value). With JavaScript each change applies at once. */
export function FuelxFilters({ path, fields }: { path: string; fields: FilterField[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function apply(form: HTMLFormElement, changed = "") {
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v) p.set(k, v);
    // a new manufacturer invalidates the model, and either may invalidate the year
    if (changed === "make") p.delete("model");
    if (changed === "make" || changed === "model") p.delete("year");
    const qs = p.toString();
    startTransition(() => router.push(qs ? `${path}?${qs}` : path, { scroll: false }));
  }

  return (
    <form
      method="get"
      action={path}
      aria-label="Filter FuelX listings"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        apply(e.currentTarget);
      }}
      onChange={(e) => apply(e.currentTarget, e.target instanceof HTMLSelectElement ? e.target.name : "")}
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-[repeat(6,minmax(0,1fr))_auto] lg:items-end"
    >
      {fields.map((f) => (
        <div key={f.name} className={cn("min-w-0", f.wide && "col-span-2 md:col-span-1")}>
          <label htmlFor={`fx-${f.name}`} className="mb-1.5 block font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">
            {f.label}
          </label>
          <div className="relative">
            {/* key: re-mount on navigation so the server's validated value always wins */}
            <select
              key={f.value}
              id={`fx-${f.name}`}
              name={f.name}
              defaultValue={f.value}
              disabled={f.disabled}
              className="h-11 w-full appearance-none rounded-md border border-line bg-ink px-3 pr-9 text-sm text-white transition-colors hover:border-white/40 focus-visible:border-brand disabled:cursor-not-allowed disabled:opacity-40"
            >
              <option value="">{f.empty}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          </div>
        </div>
      ))}
      <Button type="submit" variant="outline-light" size="lg" className="col-span-2 md:col-span-1">
        {pending ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <SlidersHorizontal data-icon="inline-start" />}
        Apply
      </Button>
    </form>
  );
}