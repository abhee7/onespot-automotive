"use client";

import { BadgeCheck, Bike, CircleSlash } from "lucide-react";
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
  const yours = `your ${bike.model} ${bike.year}`;
  // only a verified fitment is called a fit, and only it is green
  const state = !match ? "none" : match.verified ? "verified" : "listed";
  const Icon = { none: CircleSlash, verified: BadgeCheck, listed: Bike }[state];
  return (
    <div
      role="status"
      className={cn(
        "mt-6 flex w-full max-w-xl items-start gap-3 rounded-lg border p-3.5",
        state === "verified" ? "border-success/40 bg-success/10" : state === "listed" ? "border-warning/40 bg-warning/10" : "border-line-strong bg-surface",
      )}
    >
      <Icon
        className={cn("mt-0.5 size-5 shrink-0", state === "verified" ? "text-success" : state === "listed" ? "text-warning" : "text-text-muted")}
        aria-hidden="true"
      />
      <p className="text-[0.9375rem] font-medium leading-snug">
        {state === "verified" ? `Fits ${yours}` : state === "listed" ? `Listed for ${yours}` : `Not listed for ${yours}`}
        {state === "listed" && <span className="mt-0.5 block text-sm font-normal text-text-muted">Unverified fitment — confirm with Onespot</span>}
        {state === "none" && <span className="mt-0.5 block text-sm font-normal text-text-muted">Check with us before you order.</span>}
      </p>
    </div>
  );
}
