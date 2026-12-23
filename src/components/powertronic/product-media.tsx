"use client";

import { useState } from "react";
import { Expand } from "lucide-react";
import { LightboxDialog } from "@/components/modifications/lightbox-dialog";
import { MediaFrame } from "@/components/shared/media-frame";
import type { ImageDTO } from "@/types";

// Product photography for the PowerTRONIC page. Callers pass only Onespot-hosted (UPLOADED) images from
// getPowertronicImages(); without any, the hero and the accessories simply show no photo.

/** Accessory card photo: the first image, opening a full-screen viewer with all of the accessory's images. */
export function AccessoryMedia({ images, name }: { images: ImageDTO[]; name: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const first = images[0];
  if (!first) return null;
  const more = images.length - 1;
  return (
    <>
      <button
        type="button"
        onClick={() => setIndex(0)}
        aria-label={`View ${name} ${images.length === 1 ? "photo" : `photos (${images.length})`} full screen`}
        className="group relative block w-full cursor-zoom-in focus-visible:-outline-offset-4"
      >
        <MediaFrame
          src={first.url}
          alt={first.alt || name}
          ratio="16/9"
          fit="plinth"
          zoom
          maxWidth={1000}
          sizes="(min-width: 1440px) 680px, (min-width: 768px) 48vw, 100vw"
          className="rounded-none"
        />
        <span className="pointer-events-none absolute bottom-3 right-3 flex h-10 items-center gap-2 rounded-full bg-ink/85 px-3.5 text-[0.8125rem] tabular-nums">
          {more > 0 && <span>+{more}</span>}
          <Expand className="size-4" aria-hidden="true" />
        </span>
      </button>
      <LightboxDialog images={images.map((i) => ({ url: i.url, alt: i.alt || name }))} index={index} onIndexChange={setIndex} title={`${name} image viewer`} />
    </>
  );
}
