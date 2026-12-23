"use client";

import Link from "next/link";
import { buildHref } from "@/components/build/build-href";
import { chipClass } from "@/components/shared/chip";
import { useHydrated } from "@/hooks/use-hydrated";
import { bikeHref, useGarage } from "@/lib/stores/garage";

/** Saved motorcycles as shortcuts. Always one line high, so it does not move the page when the garage loads. */
export function GarageStrip({ target = "listing" }: { target?: "listing" | "build" }) {
  const hydrated = useHydrated();
  const stored = useGarage((s) => s.bikes);
  const activeId = useGarage((s) => s.activeId);
  const setActive = useGarage((s) => s.setActive);
  const bikes = hydrated ? stored : [];

  return (
    <div className="mt-6 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
      <h2 className="type-label">My Garage</h2>
      {bikes.length === 0 ? (
        <p className="type-small text-text-muted">The bike you choose is saved on this device, so the rest of the store remembers it.</p>
      ) : (
        <ul className="scrollbar-none -mx-1 flex max-w-full gap-2 overflow-x-auto p-1">
          {bikes.map((b) => (
            <li key={b.id}>
              <Link href={target === "build" ? buildHref(b) : bikeHref(b)} onClick={() => setActive(b.id)} className={chipClass({ active: b.id === activeId })}>
                {b.brandName} {b.model} <span className="tabular-nums text-text-muted">{b.year}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
