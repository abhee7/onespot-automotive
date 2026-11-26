import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { DemoBadge } from "@/components/shared/demo-badge";
import { imageUrl } from "@/lib/format";
import type { ModificationDTO } from "@/types";

export function BuildCard({ mod }: { mod: ModificationDTO }) {
  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/3] overflow-hidden rounded-md border border-line bg-surface">
        <Image
          src={imageUrl(mod.coverImage, 1000)}
          alt={`${mod.title} on a ${mod.bikeMake} ${mod.bikeModel}`}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition duration-700 ease-out group-hover:scale-[1.04]"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
        {mod.isSample && <DemoBadge label="Sample build" className="absolute left-3 top-3" />}
      </div>
      <div className="flex flex-1 flex-col gap-2 pt-5">
        <p className="font-heading text-[11px] font-medium uppercase tracking-[0.18em] text-brand">{mod.buildType}</p>
        <h3 className="font-heading text-xl font-bold uppercase leading-tight tracking-tight">
          <Link href={`/modifications/${mod.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {mod.title}
          </Link>
        </h3>
        <p className="text-xs uppercase tracking-[0.12em] text-text-muted">
          {mod.bikeMake} {mod.bikeModel}
        </p>
        <p className="line-clamp-3 text-sm leading-relaxed text-text-muted">{mod.summary}</p>
        <div className="mt-auto flex items-center justify-between border-t border-line pt-4 text-xs text-text-muted">
          {mod.durationDays ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" aria-hidden="true" />
              {mod.durationDays} {mod.durationDays === 1 ? "day" : "days"}
            </span>
          ) : (
            <span />
          )}
          <span className="inline-flex items-center gap-1 font-heading font-semibold uppercase tracking-[0.16em] text-white transition-colors group-hover:text-brand">
            View build <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </article>
  );
}
