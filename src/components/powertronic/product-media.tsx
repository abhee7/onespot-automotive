"use client";

import { useState } from "react";
import Image from "next/image";
import { Expand } from "lucide-react";
import { LightboxDialog } from "@/components/modifications/lightbox-dialog";
import { imageUrl } from "@/lib/format";
import type { ImageDTO } from "@/types";

// Product photography for the PowerTRONIC page. Callers pass only Onespot-hosted (UPLOADED) images from
// getPowertronicImages(); with none, the page keeps the abstract MapMesh (tech-art.tsx) and accessories show no media.

/** Hero visual: the main ECU photo. The page falls back to MapMesh when there is none. */
export function HeroProductImage({ image, name }: { image: ImageDTO; name: string }) {
  return (
    <div className="relative mx-auto aspect-[4/3] w-full max-w-xl overflow-hidden rounded-md border border-line bg-surface/60">
      <Image
        src={imageUrl(image.url, 1200)}
        alt={image.alt || name}
        fill
        preload
        sizes="(min-width: 1440px) 576px, (min-width: 1024px) 40vw, 100vw"
        className="object-contain p-6 sm:p-10"
      />
    </div>
  );
}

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
        className="group relative block aspect-[16/10] w-full cursor-zoom-in overflow-hidden rounded-sm border border-line bg-ink/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <Image
          src={imageUrl(first.url, 1000)}
          alt={first.alt || name}
          fill
          sizes="(min-width: 1440px) 620px, (min-width: 768px) 45vw, 100vw"
          className="object-contain p-4 transition-transform duration-300 ease-out group-hover:scale-[1.03] sm:p-6"
        />
        <span className="pointer-events-none absolute bottom-3 right-3 flex h-9 items-center gap-2 rounded-sm border border-line bg-ink/70 px-2.5 text-xs tabular-nums backdrop-blur-sm">
          {more > 0 && <span>+{more}</span>}
          <Expand className="size-4" aria-hidden="true" />
        </span>
      </button>
      <LightboxDialog images={images.map((i) => ({ url: i.url, alt: i.alt || name }))} index={index} onIndexChange={setIndex} title={`${name} image viewer`} />
    </>
  );
}
