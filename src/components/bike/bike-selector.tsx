"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHydrated } from "@/hooks/use-hydrated";
import { bikeHref, selectActiveBike, useGarage, type GarageBike } from "@/lib/stores/garage";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";

export type BikeSelection = { brandSlug: string; modelSlug: string; year: number };

type Props = {
  brands: BikeBrandDTO[];
  initial?: BikeSelection;
  variant?: "hero" | "compact";
  /** Called after the bike has been saved to the garage. */
  onSelect?: (bike: GarageBike) => void;
  /** Navigate to the bike listing after selecting (default true). */
  navigate?: boolean;
  submitLabel?: string;
  className?: string;
};

type Sel = { brand?: string; model?: string; year?: string };

export function BikeSelector({
  brands,
  initial,
  variant = "compact",
  onSelect,
  navigate = true,
  submitLabel = "Find accessories",
  className,
}: Props) {
  const router = useRouter();
  const uid = useId();
  const hydrated = useHydrated();
  const garageBike = useGarage(selectActiveBike);
  const save = useGarage((s) => s.save);

  const base: Sel = initial
    ? { brand: initial.brandSlug, model: initial.modelSlug, year: String(initial.year) }
    : hydrated && garageBike
      ? { brand: garageBike.brandSlug, model: garageBike.modelSlug, year: String(garageBike.year) }
      : {};
  const [touched, setTouched] = useState<Sel | null>(null);
  const sel = touched ?? base;

  const brand = brands.find((b) => b.slug === sel.brand);
  const model = brand?.models.find((m) => m.modelSlug === sel.model);
  const year = model && sel.year && model.years.includes(Number(sel.year)) ? sel.year : undefined;
  const ready = !!(brand && model && year);
  const hero = variant === "hero";

  function submit() {
    if (!brand || !model || !year) return;
    const bike = save({
      motorcycleSlug: model.slug,
      brandName: brand.name,
      brandSlug: brand.slug,
      model: model.model,
      modelSlug: model.modelSlug,
      year: Number(year),
      imageUrl: model.imageUrl,
    });
    onSelect?.(bike);
    if (navigate) router.push(bikeHref(bike));
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      aria-label="Select your motorcycle"
      className={cn(
        // the fields follow the width of this form, not of the screen: it also sits in dialogs and narrow columns
        "@container",
        hero && "rounded-panel border border-line-strong/70 bg-ink-2/90 p-4 shadow-lift backdrop-blur-md sm:p-6",
        className,
      )}
    >
      <div
        className={cn(
          "grid gap-4",
          hero
            ? "@xl:grid-cols-2 @xl:items-end @xl:gap-5 @5xl:grid-cols-[1.1fr_1.3fr_1fr_auto]"
            : "@4xl:grid-cols-[1fr_1fr_1fr_auto] @4xl:items-end",
        )}
      >
        <Step
          id={`${uid}-brand`}
          n={1}
          label="Manufacturer"
          note={`${brands.length} to choose from`}
          placeholder="Select manufacturer"
          value={brand?.slug}
          onChange={(v) => setTouched({ brand: v })}
          options={brands.map((b) => ({ value: b.slug, label: b.name }))}
        />
        <Step
          id={`${uid}-model`}
          n={2}
          label="Model"
          note={brand ? `${brand.models.length} ${brand.models.length === 1 ? "model" : "models"}` : undefined}
          placeholder={brand ? "Select model" : "Choose a manufacturer first"}
          disabled={!brand}
          value={model?.modelSlug}
          onChange={(v) => setTouched({ brand: sel.brand, model: v })}
          options={brand?.models.map((m) => ({ value: m.modelSlug, label: m.model })) ?? []}
        />
        <Step
          id={`${uid}-year`}
          n={3}
          label="Year"
          placeholder={model ? "Select year" : "Choose a model first"}
          disabled={!model}
          value={year}
          onChange={(v) => setTouched({ brand: sel.brand, model: sel.model, year: v })}
          options={model?.years.map((y) => ({ value: String(y), label: String(y) })) ?? []}
        />
        <Button type="submit" variant="brand" size="xl" disabled={!ready} className={cn("w-full", hero ? "@xl:h-12" : "h-12")}>
          {submitLabel}
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>
    </form>
  );
}

function Step({
  id,
  n,
  label,
  note,
  placeholder,
  disabled = false,
  value,
  onChange,
  options,
}: {
  id: string;
  n: number;
  label: string;
  note?: string;
  placeholder: string;
  disabled?: boolean;
  value: string | undefined;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={cn("text-sm font-medium transition-colors", disabled ? "text-text-muted" : "text-white")}>
          <span aria-hidden="true" className={cn("mr-2 font-heading tabular-nums", !disabled && "text-brand")}>
            {n}
          </span>
          {label}
        </label>
        <span aria-live={n === 2 ? "polite" : undefined} className="truncate text-[0.8125rem] text-text-muted">
          {note}
        </span>
      </div>
      {/* "" keeps the select controlled when a choice is cleared by the step before it */}
      <Select value={value ?? ""} disabled={disabled} onValueChange={(v) => v && onChange(v)}>
        <SelectTrigger id={id} className="w-full px-3.5 text-base data-[size=default]:h-12">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="min-h-11 pl-3 text-base tabular-nums sm:min-h-9 sm:text-[0.9375rem]">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
