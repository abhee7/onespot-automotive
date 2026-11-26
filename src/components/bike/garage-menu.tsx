"use client";

import { useState } from "react";
import { Bike } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useHydrated } from "@/hooks/use-hydrated";
import { selectActiveBike, useGarage } from "@/lib/stores/garage";
import type { BikeBrandDTO } from "@/types";
import { GaragePanel } from "./garage-panel";

/** Header button (desktop) opening the MY GARAGE popover. */
export function GarageMenu({ brands }: { brands: BikeBrandDTO[] }) {
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const active = useGarage(selectActiveBike);
  const bike = hydrated ? active : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={bike ? `My garage, active bike ${bike.brandName} ${bike.model} ${bike.year}` : "My garage"}
          className="hidden h-10 items-center gap-2 rounded-md px-2.5 font-heading text-xs font-semibold uppercase tracking-[0.14em] text-white/85 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
        >
          <Bike className="size-5" aria-hidden="true" />
          {/* label collapses to icon-only where the 9-link desktop nav needs the room */}
          <span className="max-w-[9rem] truncate lg:inline xl:hidden 2xl:inline">{bike ? bike.model : "Garage"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] rounded-md border border-line bg-ink p-5">
        <GaragePanel brands={brands} onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
