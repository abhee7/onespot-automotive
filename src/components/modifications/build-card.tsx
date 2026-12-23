import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ImageReveal } from "@/components/motion/image-reveal";
import { DemoBadge } from "@/components/shared/demo-badge";
import { MediaFrame } from "@/components/shared/media-frame";
import { TILE_SIZES, type TileSize } from "@/components/modifications/tile-layout";
import { cn } from "@/lib/utils";
import type { ModificationDTO } from "@/types";

/** A build as a photo tile. Its size comes from the grid around it (see tile-layout.ts). */
export function BuildCard({ mod, size = "third" }: { mod: ModificationDTO; size?: TileSize }) {
  const lead = size === "lead";
  return (
    <article className="group relative h-full">
      <ImageReveal
        className={cn(
          "rounded-card",
          lead ? "aspect-[4/5] sm:aspect-[3/2] lg:aspect-[21/9]" : "aspect-[4/5] lg:aspect-auto lg:h-[30rem]",
        )}
      >
        <MediaFrame
          src={mod.coverImage}
          alt={`${mod.title} on a ${mod.bikeMake} ${mod.bikeModel}`}
          ratio="fill"
          scrim="bottom"
          zoom
          sizes={TILE_SIZES[size]}
          maxWidth={lead ? 2000 : 1200}
        />
      </ImageReveal>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-5 sm:p-7">
        <div className="min-w-0">
          <p className="type-label flex flex-wrap items-center gap-x-3 gap-y-2 text-white/85">
            {mod.isSample && <DemoBadge label="Sample build" />}
            <span>
              {mod.bikeMake} {mod.bikeModel}
            </span>
          </p>
          <h3 className={cn("mt-2 text-balance break-words", lead ? "display type-h2" : "type-h3")}>
            <Link
              href={`/modifications/${mod.slug}`}
              className="pointer-events-auto outline-none after:absolute after:inset-0 after:content-['']"
            >
              {mod.title}
            </Link>
          </h3>
          <p className="type-small mt-2 text-white/75">
            {mod.buildType}
            {mod.durationDays ? `, ${mod.durationDays} ${mod.durationDays === 1 ? "day" : "days"}` : ""}
          </p>
          {lead && <p className="type-body mt-4 line-clamp-2 hidden max-w-xl text-white/85 sm:block">{mod.summary}</p>}
        </div>
        <ArrowUpRight
          className="size-6 shrink-0 text-white transition duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-card border border-white/10 transition-colors duration-300 group-hover:border-white/25 group-has-[a:focus-visible]:border-2 group-has-[a:focus-visible]:border-brand"
      />
    </article>
  );
}
