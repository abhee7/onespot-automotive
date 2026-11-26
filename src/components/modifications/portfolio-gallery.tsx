"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LightboxDialog } from "./lightbox-dialog";

export type PortfolioItem = { url: string; alt: string; type: string; caption?: string };

const ASPECTS = ["aspect-[4/5]", "aspect-square", "aspect-[4/3]", "aspect-[3/4]", "aspect-[5/4]"];

export function PortfolioGallery({ items }: { items: PortfolioItem[] }) {
  const types = useMemo(() => [...new Set(items.map((i) => i.type))], [items]);
  const [filter, setFilter] = useState<string>("All");
  const [index, setIndex] = useState<number | null>(null);
  const visible = filter === "All" ? items : items.filter((i) => i.type === filter);

  return (
    <div>
      <div role="group" aria-label="Filter by build type" className="flex flex-wrap gap-2">
        {["All", ...types].map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={filter === t}
            onClick={() => setFilter(t)}
            className={cn(
              "h-10 rounded-sm border px-4 font-heading text-xs font-semibold uppercase tracking-[0.14em] transition-colors",
              filter === t ? "border-brand bg-brand text-ink" : "border-line hover:border-white",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        Showing {visible.length} images
      </p>

      <ul className="mt-10 columns-2 gap-3 sm:gap-4 lg:columns-3">
        {visible.map((img, i) => (
          <li key={img.url} className="mb-3 break-inside-avoid sm:mb-4">
            <button
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Open image: ${img.alt}`}
              className="group relative block w-full overflow-hidden rounded-md border border-line bg-surface"
            >
              <div className={cn("relative", ASPECTS[i % ASPECTS.length])}>
                <Image
                  src={imageUrl(img.url, 800)}
                  alt={img.alt}
                  fill
                  sizes="(min-width: 1024px) 33vw, 50vw"
                  className="object-cover transition duration-700 ease-out group-hover:scale-[1.04]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent p-3 pt-10 text-left opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  <span className="font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-brand">{img.type}</span>
                  {img.caption && <span className="mt-0.5 block text-xs">{img.caption}</span>}
                </div>
              </div>
            </button>
          </li>
        ))}
      </ul>

      <LightboxDialog
        images={visible.map((v) => ({ url: v.url, alt: v.alt, caption: v.caption ? `${v.type} · ${v.caption}` : v.type }))}
        index={index}
        onIndexChange={setIndex}
        title="Our work gallery"
      />
    </div>
  );
}
