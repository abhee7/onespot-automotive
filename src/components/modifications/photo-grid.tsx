"use client";

import { useState } from "react";
import { DemoBadge } from "@/components/shared/demo-badge";
import { MediaFrame } from "@/components/shared/media-frame";
import { TILE_SIZES, TILE_SPAN, tileLayout, tileStraggler } from "@/components/modifications/tile-layout";
import { cn } from "@/lib/utils";
import { LightboxDialog, type LightboxImage } from "./lightbox-dialog";

export type Photo = LightboxImage & {
  /** Short text shown on the photo, e.g. the build it belongs to. */
  label?: string;
  /** Badge above the label, e.g. "Sample build". */
  tag?: string;
};

/** Photos on tiles of different sizes that open full screen. */
export function PhotoGrid({ photos, title, className }: { photos: Photo[]; title: string; className?: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const sizes = tileLayout(photos.length);
  return (
    <>
      <ul className={cn("grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-12", className)}>
        {photos.map((p, i) => {
          const lead = sizes[i] === "lead";
          const full = lead || tileStraggler(photos.length, i);
          return (
            <li key={p.url} className={cn(TILE_SPAN[sizes[i]], full && "max-lg:col-span-2")}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Open photo ${i + 1} of ${photos.length}: ${p.alt}`}
                className={cn(
                  "group relative block w-full overflow-hidden rounded-card",
                  lead ? "aspect-[4/3] sm:aspect-[3/2] lg:aspect-[21/9]" : "lg:aspect-auto lg:h-96",
                  !lead && (full ? "max-lg:aspect-[3/2]" : "max-lg:aspect-square"),
                )}
              >
                <MediaFrame
                  src={p.url}
                  alt=""
                  ratio="fill"
                  zoom
                  scrim={p.label ? "bottom" : undefined}
                  sizes={full ? TILE_SIZES.lead : TILE_SIZES[sizes[i]].replace("100vw", "50vw")}
                  maxWidth={lead ? 2000 : 1200}
                />
                {p.label && (
                  <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 p-3 text-left sm:p-5">
                    {p.tag && <DemoBadge label={p.tag} />}
                    <span className="type-label line-clamp-2 text-white">{p.label}</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <LightboxDialog images={photos} index={index} onIndexChange={setIndex} title={title} />
    </>
  );
}
