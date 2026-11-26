"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { imageUrl } from "@/lib/format";

export type LightboxImage = { url: string; alt: string; caption?: string };

type Props = {
  images: LightboxImage[];
  index: number | null;
  onIndexChange: (i: number | null) => void;
  title?: string;
};

/** Accessible image lightbox: Esc closes, arrow keys / buttons navigate, focus is trapped by Radix. */
export function LightboxDialog({ images, index, onIndexChange, title = "Image viewer" }: Props) {
  const open = index !== null;
  const current = index !== null ? images[index] : null;
  const count = images.length;

  function step(d: number) {
    if (index === null || count === 0) return;
    onIndexChange((index + d + count) % count);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onIndexChange(null)}>
      <DialogContent
        className="top-0 left-0 h-dvh max-w-none translate-x-0 translate-y-0 content-center gap-0 rounded-none border-0 bg-ink/95 p-0 sm:max-w-none"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">
          {current ? `Image ${index! + 1} of ${count}: ${current.alt}` : "Image"}
        </DialogDescription>
        {current && (
          <figure className="relative mx-auto h-[calc(100dvh-7rem)] w-full max-w-6xl">
            <Image
              src={imageUrl(current.url, 1800)}
              alt={current.alt}
              fill
              sizes="100vw"
              className="object-contain"
              priority
            />
          </figure>
        )}
        <div className="flex h-20 items-center justify-between gap-4 px-5 sm:px-10">
          <p className="min-w-0 truncate text-xs text-text-muted">
            <span className="tabular-nums text-white">
              {index !== null ? index + 1 : 0} / {count}
            </span>
            {current?.caption && <span className="ml-3">{current.caption}</span>}
          </p>
          {count > 1 && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous image"
                className="flex size-11 items-center justify-center rounded-md border border-line transition-colors hover:border-brand hover:text-brand"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next image"
                className="flex size-11 items-center justify-center rounded-md border border-line transition-colors hover:border-brand hover:text-brand"
              >
                <ChevronRight className="size-5" />
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
