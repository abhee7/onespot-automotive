"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { LightboxDialog } from "@/components/modifications/lightbox-dialog";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ImageDTO } from "@/types";

export function ProductGallery({ images, name, discount }: { images: ImageDTO[]; name: string; discount?: number | null }) {
  const [index, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const count = images.length;

  if (count === 0) {
    return (
      <div className="space-y-3">
        <div className="relative aspect-square overflow-hidden rounded-md border border-line bg-surface">
          <ImagePlaceholder />
        </div>
        <p className="text-xs text-text-muted">Photos coming soon. Ask us on WhatsApp if you would like pictures before you order.</p>
      </div>
    );
  }
  const current = images[index];
  const go = (d: number) => setIndex((i) => (i + d + count) % count);

  return (
    <div
      className="space-y-3"
      role="group"
      aria-roledescription="carousel"
      aria-label={`${name} images`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <div
        className="group relative aspect-square overflow-hidden rounded-md border border-line bg-surface"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
        onMouseLeave={() => setZoom(null)}
      >
        <button
          type="button"
          onClick={() => setLightbox(index)}
          aria-label={`Open ${current.alt || name} in full-screen viewer`}
          className="absolute inset-0 z-[1] cursor-zoom-in"
        />
        <Image
          key={current.url}
          src={imageUrl(current.url, 1400)}
          alt={current.alt || name}
          fill
          priority={index === 0}
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover transition-transform duration-200 ease-out"
          style={zoom ? { transform: "scale(1.8)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        />
        {discount ? (
          <span className="absolute left-3 top-3 z-[2] rounded-sm bg-brand px-1.5 py-0.5 font-heading text-[11px] font-bold uppercase tracking-wider text-ink">
            -{discount}%
          </span>
        ) : null}
        <span className="pointer-events-none absolute bottom-3 right-3 z-[2] flex size-9 items-center justify-center rounded-sm border border-line bg-ink/70 backdrop-blur-sm">
          <Expand className="size-4" aria-hidden="true" />
        </span>
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 z-[2] flex size-10 -translate-y-1/2 items-center justify-center rounded-sm border border-line bg-ink/70 backdrop-blur-sm transition-colors hover:border-brand hover:text-brand"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next image"
              className="absolute right-3 top-1/2 z-[2] flex size-10 -translate-y-1/2 items-center justify-center rounded-sm border border-line bg-ink/70 backdrop-blur-sm transition-colors hover:border-brand hover:text-brand"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
        <p className="sr-only" aria-live="polite">
          Image {index + 1} of {count}
        </p>
      </div>

      {count > 1 && (
        <ul className="grid grid-cols-5 gap-2 sm:gap-3">
          {images.map((img, i) => (
            <li key={img.url}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show image ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "relative block aspect-square w-full overflow-hidden rounded-sm border bg-surface transition-colors",
                  i === index ? "border-brand" : "border-line opacity-70 hover:opacity-100",
                )}
              >
                <Image src={imageUrl(img.url, 240)} alt="" fill sizes="120px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <LightboxDialog
        images={images.map((i) => ({ url: i.url, alt: i.alt || name }))}
        index={lightbox}
        onIndexChange={(i) => {
          setLightbox(i);
          if (i !== null) setIndex(i);
        }}
        title={`${name} image viewer`}
      />
    </div>
  );
}
