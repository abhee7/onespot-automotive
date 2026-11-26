"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Search } from "lucide-react";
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

const trigger = "h-12 w-full rounded-md border-line bg-ink text-sm";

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
  const reduce = useReducedMotion();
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

  const dur = reduce ? 0 : 0.35;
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

  const label = "font-heading text-[11px] font-semibold uppercase tracking-[0.16em]";
  const num = "mr-2 text-brand tabular-nums";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      aria-label="Select your motorcycle"
      className={cn(
        hero
          ? "grid gap-4 rounded-md border border-line bg-surface/80 p-5 backdrop-blur-md sm:p-6 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end"
          : "grid gap-4",
        className,
      )}
    >
      <div className="space-y-2">
        <label htmlFor={`${uid}-brand`} className={label}>
          <span className={num}>01</span>Brand
        </label>
        <Select
          value={sel.brand}
          onValueChange={(v) => setTouched({ brand: v })}
        >
          <SelectTrigger id={`${uid}-brand`} className={trigger}>
            <SelectValue placeholder="Select brand" />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {brands.map((b) => (
              <SelectItem key={b.slug} value={b.slug}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="h-4 text-[11px] text-text-muted">{brands.length} brands</p>
      </div>

      <motion.div className="space-y-2" initial={false} animate={{ opacity: brand ? 1 : 0.45, y: 0 }} transition={{ duration: dur }}>
        <label htmlFor={`${uid}-model`} className={label}>
          <span className={num}>02</span>Model
        </label>
        <Select
          value={model?.modelSlug}
          disabled={!brand}
          onValueChange={(v) => setTouched({ brand: sel.brand, model: v })}
        >
          <SelectTrigger id={`${uid}-model`} className={trigger}>
            <SelectValue placeholder={brand ? "Select model" : "Choose a brand first"} />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {brand?.models.map((m) => (
              <SelectItem key={m.modelSlug} value={m.modelSlug}>
                {m.model}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="h-4 text-[11px] text-text-muted" aria-live="polite">
          {brand ? `${brand.models.length} ${brand.models.length === 1 ? "model" : "models"}` : ""}
        </p>
      </motion.div>

      <motion.div className="space-y-2" initial={false} animate={{ opacity: model ? 1 : 0.45, y: 0 }} transition={{ duration: dur }}>
        <label htmlFor={`${uid}-year`} className={label}>
          <span className={num}>03</span>Year
        </label>
        <Select
          value={year}
          disabled={!model}
          onValueChange={(v) => setTouched({ brand: sel.brand, model: sel.model, year: v })}
        >
          <SelectTrigger id={`${uid}-year`} className={trigger}>
            <SelectValue placeholder={model ? "Select year" : "Choose a model first"} />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {model?.years.map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="h-4 text-[11px] text-text-muted">
          {model ? `${model.years.length} model ${model.years.length === 1 ? "year" : "years"}` : ""}
        </p>
      </motion.div>

      <Button type="submit" variant="brand" size="xl" disabled={!ready} className={cn("w-full", hero && "md:mb-6 md:w-auto")}>
        <Search data-icon="inline-start" />
        {submitLabel}
      </Button>
    </form>
  );
}
