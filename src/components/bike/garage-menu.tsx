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
          className="hidden h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2.5 font-heading text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white aria-expanded:bg-white/10 lg:inline-flex"
        >
          <span className="relative">
            <Bike className="size-5" aria-hidden="true" />
            {bike && <span aria-hidden="true" className="absolute -right-1 -top-1 size-2 rounded-full bg-brand" />}
          </span>
          {/* label collapses to icon-only where the 9-link desktop nav needs the room */}
          <span className="max-w-[9rem] truncate lg:inline xl:hidden 2xl:inline">{bike ? bike.model : "Garage"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        className="block max-h-(--radix-popover-content-available-height) w-[24rem] overflow-y-auto rounded-lg border border-line bg-ink-2 p-6 shadow-lift"
      >
        <GaragePanel brands={brands} onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
