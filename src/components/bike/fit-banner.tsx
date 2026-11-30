"use client";

import { Check, Minus } from "lucide-react";
import { useHydrated } from "@/hooks/use-hydrated";
import { selectActiveBike, useGarage } from "@/lib/stores/garage";
import { cn } from "@/lib/utils";
import type { FitmentDTO } from "@/types";
import { findFit } from "./fit";

/** Small banner near the buy box: does this product fit the active garage bike? Nothing for universal products. */
export function FitBanner({ fitment }: { fitment: FitmentDTO[] }) {
  const hydrated = useHydrated();
  const bike = useGarage(selectActiveBike);
  if (!hydrated || !bike || fitment.length === 0) return null;
  const match = findFit(fitment, bike.motorcycleSlug, bike.year);
  const fits = !!match;
  return (
    <p
      role="status"
      className={cn(
        "mt-6 inline-flex items-center gap-2 rounded-sm border px-3 py-2 font-heading text-xs font-semibold uppercase tracking-[0.12em]",
        fits ? "border-success/50 bg-success/10 text-success" : "border-line text-text-muted",
      )}
    >
      {fits ? <Check className="size-4" aria-hidden="true" /> : <Minus className="size-4" aria-hidden="true" />}
      <span>
        {fits ? (match.verified ? `Fits your ${bike.model} ${bike.year}` : `Listed for your ${bike.model} ${bike.year}`) : `Not listed for your ${bike.model} ${bike.year}`}
        {fits && !match.verified && (
          <span className="mt-0.5 block text-[10px] font-medium normal-case tracking-normal text-text-muted">
            Unverified fitment — confirm with Onespot
          </span>
        )}
      </span>
    </p>
  );
}
