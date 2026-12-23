"use client";

import Link from "next/link";
import { useState } from "react";
import { Bike } from "lucide-react";
import { BikeSelector } from "@/components/bike/bike-selector";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { bikeHref, selectActiveBike, useGarage } from "@/lib/stores/garage";
import type { BikeBrandDTO } from "@/types";

/** "My garage" card on the homepage; renders only when a bike is saved on this device. */
export function GarageCard({ brands }: { brands: BikeBrandDTO[] }) {
  const hydrated = useHydrated();
  const bike = useGarage(selectActiveBike);
  const [changing, setChanging] = useState(false);
  if (!hydrated || !bike) return null;

  return (
    <div className="mt-4 rounded-panel border border-line-strong bg-ink/85 p-5 backdrop-blur-md sm:p-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <Bike className="size-8 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <p className="type-label text-text-muted">Your bike, saved on this device</p>
            <p className="type-h3 mt-1">
              {bike.brandName} {bike.model} <span className="tabular-nums text-text-muted">{bike.year}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="surface" size="lg">
            <Link href={bikeHref(bike)}>See parts listed for it</Link>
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
