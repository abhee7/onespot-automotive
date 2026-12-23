import { BuildCard } from "@/components/modifications/build-card";
import { TILE_SPAN, tileLayout, tileStraggler } from "@/components/modifications/tile-layout";
import { cn } from "@/lib/utils";
import type { ModificationDTO } from "@/types";

/** The portfolio: every published build, in the order set in the admin, on tiles of different sizes. */
export function BuildGrid({ mods, className }: { mods: ModificationDTO[]; className?: string }) {
  const sizes = tileLayout(mods.length);
  return (
    <ul className={cn("grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-12", className)}>
      {mods.map((m, i) => (
        <li key={m.id} className={cn(TILE_SPAN[sizes[i]], tileStraggler(mods.length, i) && "sm:max-lg:col-span-2")}>
          <BuildCard mod={m} size={sizes[i]} />
        </li>
      ))}
    </ul>
  );
}
