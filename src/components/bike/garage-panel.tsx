"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Plus, Trash2 } from "lucide-react";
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
      <h2 className="type-h4">My Garage</h2>
      <p className="type-small mt-1 text-text-muted">
        {bikes.length === 0 ? "Add your bike to see the parts listed for it." : "The bike in use sets the fitment notes across the site."}
      </p>

      {bikes.length > 0 && (
        <ul className="mt-5 space-y-3">
          {bikes.map((b) => {
            const active = b.id === activeId;
            const name = `${b.brandName} ${b.model} ${b.year}`;
            return (
              <li key={b.id} className={cn("rounded-lg border p-4 transition-colors", active ? "border-brand bg-brand-soft" : "border-line bg-surface")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[0.8125rem] text-text-muted">{b.brandName}</p>
                    <p className="type-h4 truncate">
                      {b.model} <span className="font-normal tabular-nums text-text-muted">{b.year}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(b.id)}
                    aria-label={`Remove ${name} from garage`}
                    className="-mr-2.5 -mt-2.5 flex size-11 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-danger"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-5 text-sm">
                  {active ? (
                    <span className="inline-flex min-h-11 items-center gap-1.5 font-heading font-medium text-white">
                      <Check className="size-4 text-brand" aria-hidden="true" />
                      In use
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActive(b.id)}
                      className="inline-flex min-h-11 items-center font-heading font-medium text-text-muted underline-offset-4 transition-colors hover:text-white hover:underline"
                    >
                      Use this bike<span className="sr-only">: {name}</span>
                    </button>
                  )}
                  <Link
                    href={bikeHref(b)}
                    onClick={onNavigate}
                    className="inline-flex min-h-11 items-center gap-1.5 font-heading font-medium underline-offset-4 transition-colors hover:text-brand hover:underline"
                  >
                    See parts<span className="sr-only"> for {name}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-5">
        {bikes.length === 0 || adding ? (
          <BikeSelector
            brands={brands}
            variant="compact"
            submitLabel="Save and see parts"
            onSelect={() => {
              setAdding(false);
              onNavigate?.();
            }}
          />
        ) : (
          <Button type="button" variant="surface" size="lg" className="w-full" onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" />
            Add another bike
          </Button>
        )}
      </div>
      <p className="mt-4 text-[0.8125rem] leading-5 text-text-muted">Saved on this device only. Always confirm fitment with Onespot before purchase.</p>
    </div>
  );
}
