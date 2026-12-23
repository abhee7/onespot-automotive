"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, SlidersHorizontal } from "lucide-react";
import { SelectField } from "@/components/ecu/select-field";
import { Button } from "@/components/ui/button";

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
      className="grid grid-cols-2 items-end gap-x-3 gap-y-4 md:grid-cols-3 xl:grid-cols-[repeat(6,minmax(0,1fr))_auto]"
    >
      {fields.map((f) => (
        // the value in the key re-mounts the select on navigation, so the server's validated value always wins
        <SelectField
          key={`${f.name}:${f.value}`}
          id={`fx-${f.name}`}
          name={f.name}
          label={f.label}
          defaultValue={f.value}
          disabled={f.disabled}
          className={f.wide ? "col-span-2 md:col-span-1" : undefined}
        >
          <option value="">{f.empty}</option>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
      ))}
      <Button type="submit" variant="surface" size="lg" className="col-span-2 md:col-span-3 xl:col-span-1">
        {pending ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <SlidersHorizontal data-icon="inline-start" />}
        Apply
      </Button>
    </form>
  );
}