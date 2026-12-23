"use client";

import { useMemo, useState } from "react";
import { PhotoGrid } from "@/components/modifications/photo-grid";
import { chipClass } from "@/components/shared/chip";

export type PortfolioItem = {
  url: string;
  alt: string;
  type: string;
  caption?: string;
  /** From a sample build: the label is shown on the photo and in the viewer. */
  isSample?: boolean;
};

const ALL = "All";

/** Photo wall of all builds and workshop photos, filtered by build type. */
export function PortfolioGallery({ items }: { items: PortfolioItem[] }) {
  const types = useMemo(() => [...new Set(items.map((i) => i.type))], [items]);
  const [filter, setFilter] = useState<string>(ALL);
  const visible = filter === ALL ? items : items.filter((i) => i.type === filter);

  return (
    <div>
      {types.length > 1 && (
        <div
          role="group"
          aria-label="Filter by build type"
          className="scrollbar-none -mx-5 mb-8 flex gap-2 overflow-x-auto px-5 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {[ALL, ...types].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={filter === t}
              onClick={() => setFilter(t)}
              className={chipClass({ active: filter === t })}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        Showing {visible.length} {visible.length === 1 ? "photo" : "photos"}
      </p>
      <PhotoGrid
        key={filter}
        title="Our work gallery"
        photos={visible.map((v) => ({
          url: v.url,
          alt: v.alt,
          label: v.caption ?? v.type,
          tag: v.isSample ? "Sample build" : undefined,
          caption: [v.type, v.caption, v.isSample && "Sample build"].filter(Boolean).join(" · "),
        }))}
      />
    </div>
  );
}
