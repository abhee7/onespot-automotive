"use client";

import { useState } from "react";
import Image from "next/image";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ImageDTO } from "@/types";
import { LightboxDialog } from "./lightbox-dialog";

/** Grid of images that open in a lightbox. */
export function ImageGrid({ images, title, className }: { images: ImageDTO[]; title: string; className?: string }) {
  const [index, setIndex] = useState<number | null>(null);
  return (
    <>
      <ul className={cn("grid grid-cols-2 gap-3 md:grid-cols-3", className)}>
        {images.map((img, i) => (
          <li key={img.url} className={cn(i === 0 && images.length > 2 && "col-span-2 row-span-2")}>
            <button
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Open image ${i + 1} of ${images.length}: ${img.alt}`}
              className="group relative block aspect-square h-full w-full overflow-hidden rounded-md border border-line bg-surface"
            >
              <Image
                src={imageUrl(img.url, 900)}
                alt={img.alt}
                fill
                sizes="(min-width: 1024px) 30vw, 50vw"
                className="object-cover transition duration-700 ease-out group-hover:scale-[1.04]"
              />
            </button>
          </li>
        ))}
      </ul>
      <LightboxDialog images={images} index={index} onIndexChange={setIndex} title={title} />
    </>
  );
}
