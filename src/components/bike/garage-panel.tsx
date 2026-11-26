"use client";

import { useState } from "react";
import Link from "next/link";
import { Bike, Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { bikeHref, useGarage } from "@/lib/stores/garage";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";
import { BikeSelector } from "./bike-selector";

/** Contents of the MY GARAGE popover / mobile section. */
export function GaragePanel({ brands, onNavigate }: { brands: BikeBrandDTO[]; onNavigate?: () => void }) {
  const hydrated = useHydrated();
  const storedBikes = useGarage((s) => s.bikes);
  const activeId = useGarage((s) => s.activeId);
  const setActive = useGarage((s) => s.setActive);
  const remove = useGarage((s) => s.remove);
  const [adding, setAdding] = useState(false);
  const bikes = hydrated ? storedBikes : [];

  return (
    <div>
      <h2 className="font-heading text-sm font-bold uppercase tracking-[0.18em]">My garage</h2>

      {bikes.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">Add your bike to see parts that fit.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {bikes.map((b) => {
            const active = b.id === activeId;
            return (
              <li key={b.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-text-muted">{b.brandName}</p>
                    <p className="truncate font-heading text-base font-semibold">
                      {b.model} <span className="tabular-nums text-text-muted">{b.year}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(b.id)}
                    aria-label={`Remove ${b.brandName} ${b.model} ${b.year} from garage`}
                    className="flex size-7 shrink-0 items-center justify-center rounded-sm text-text-muted transition-colors hover:text-danger"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setActive(b.id)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-sm border px-2 font-heading font-semibold uppercase tracking-[0.12em] transition-colors",
                      active ? "border-brand text-brand" : "border-line text-text-muted hover:border-white hover:text-white",
                    )}
                  >
                    {active && <Check className="size-3" aria-hidden="true" />}
                    {active ? "Active" : "Set active"}
                  </button>
                  <Link
                    href={bikeHref(b)}
                    onClick={onNavigate}
                    className="font-heading font-semibold uppercase tracking-[0.12em] underline-offset-4 hover:text-brand hover:underline"
                  >
                    Browse accessories
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4">
        {bikes.length === 0 || adding ? (
          <BikeSelector
            brands={brands}
            variant="compact"
            submitLabel="Add & browse"
            onSelect={() => {
              setAdding(false);
              onNavigate?.();
            }}
          />
        ) : (
          <Button type="button" variant="outline-light" size="lg" className="w-full" onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" />
            Add a bike
          </Button>
        )}
      </div>
      <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-text-muted">
        <Bike className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Fitment shown is sample data. Confirm with Onespot before purchase.
      </p>
    </div>
  );
}
