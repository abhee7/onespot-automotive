"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { bikeHref, useGarage, type GarageBikeInput } from "@/lib/stores/garage";
import { cn } from "@/lib/utils";

/**
 * Last step of Shop by Bike: every model year with the number of products listed for it. Choosing a year saves the
 * motorcycle to My Garage and opens its products.
 */
export function YearPicker({ bike, years }: { bike: Omit<GarageBikeInput, "year">; years: { year: number; count: number }[] }) {
  const save = useGarage((s) => s.save);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {years.map(({ year, count }) => (
        <li key={year}>
          <Link
            href={bikeHref({ ...bike, year })}
            onClick={() => save({ ...bike, year })}
            className="card-surface card-link group flex h-full flex-col p-4 sm:p-5"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="type-h3 tabular-nums">{year}</span>
              <ArrowRight
                className="size-4 shrink-0 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                aria-hidden="true"
              />
            </span>
            <span className={cn("mt-2 text-sm tabular-nums", count === 0 ? "text-text-muted" : "text-white/85")}>
              {count === 0 ? "None listed yet" : `${count} ${count === 1 ? "part" : "parts"} listed`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
