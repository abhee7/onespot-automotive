"use client";

import Link from "next/link";
import { useState } from "react";
import { Bike } from "lucide-react";
import { BikeSelector } from "@/components/bike/bike-selector";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { bikeHref, selectActiveBike, useGarage } from "@/lib/stores/garage";
import type { BikeBrandDTO } from "@/types";

/** "MY GARAGE" card on the homepage; renders only when a bike is saved. */
export function GarageCard({ brands }: { brands: BikeBrandDTO[] }) {
  const hydrated = useHydrated();
  const bike = useGarage(selectActiveBike);
  const [changing, setChanging] = useState(false);
  if (!hydrated || !bike) return null;

  return (
    <div className="mt-6 rounded-md border border-brand/50 bg-ink/80 p-5 backdrop-blur-md sm:p-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <Bike className="size-8 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">My garage</p>
            <p className="mt-1 font-heading text-xl font-bold uppercase tracking-tight">
              {bike.brandName} {bike.model} <span className="tabular-nums text-text-muted">{bike.year}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="brand" size="lg">
            <Link href={bikeHref(bike)}>Browse compatible accessories</Link>
          </Button>
          <Button type="button" variant="outline-light" size="lg" aria-expanded={changing} onClick={() => setChanging((v) => !v)}>
            Change bike
          </Button>
        </div>
      </div>
      {changing && (
        <div className="mt-5 border-t border-line pt-5">
          <BikeSelector brands={brands} variant="hero" />
        </div>
      )}
    </div>
  );
}
