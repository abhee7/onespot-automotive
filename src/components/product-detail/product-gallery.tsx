"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { LightboxDialog, useSwipe } from "@/components/modifications/lightbox-dialog";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ImageDTO } from "@/types";

type Props = {
  images: ImageDTO[];
  name: string;
  discount?: number | null;
  /** "cover" fills the square frame (lifestyle shots); "contain" shows the whole image on the surface background (hardware shots). */
  fit?: "cover" | "contain";
  /** `sizes` for the main image; the default suits the two-column product page. */
  sizes?: string;
  /** Preload the first image. Only for a gallery that is the page's main (above the fold) image. */
  preload?: boolean;
};

export function ProductGallery({ images, name, discount, fit = "cover", sizes = "(min-width: 1024px) 50vw, 100vw", preload = true }: Props) {
  const [active, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const thumbsRef = useRef<HTMLUListElement>(null);
  const count = images.length;
  const index = Math.min(active, Math.max(count - 1, 0));
  const go = (d: number) => setIndex((i) => (Math.min(i, count - 1) + d + count) % count);
  const swipe = useSwipe(go, { enabled: count > 1 });
  const contain = fit === "contain";

  // keep the active thumbnail visible in the horizontally scrolling strip (scrolls the strip only, never the page)
  useEffect(() => {
    const list = thumbsRef.current;
    const item = list?.children[index] as HTMLElement | undefined;
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const left = item.offsetLeft;
    const right = left + item.offsetWidth;
    if (left < list.scrollLeft) list.scrollTo({ left, behavior: "smooth" });
    else if (right > list.scrollLeft + list.clientWidth) list.scrollTo({ left: right - list.clientWidth, behavior: "smooth" });
  }, [index]);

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
  const scrollThumbs = count > 5;

  return (
    <div
      className="space-y-3"
      role="group"
      aria-roledescription="carousel"
      aria-label={`${name} images`}
      tabIndex={0}
      onKeyDown={(e) => {
        // the lightbox is portalled but still bubbles here through React; it handles its own arrows
        if (!e.currentTarget.contains(e.target as Node)) return;
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <div
        className="group relative aspect-square touch-pan-y select-none overflow-hidden rounded-md border border-line bg-surface"
        onPointerMove={(e) => {
          swipe.handlers.onPointerMove(e);
          if (e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setZoom(null);
        }}
        onPointerDown={swipe.handlers.onPointerDown}
        onPointerUp={swipe.handlers.onPointerUp}
        onPointerCancel={swipe.handlers.onPointerCancel}
      >
        <button
          type="button"
          onClick={() => {
            if (!swipe.wasSwipe()) setLightbox(index);
          }}
          aria-label={`Open ${current.alt || name} in full-screen viewer`}
          className="absolute inset-0 z-[1] cursor-zoom-in"
        />
        <Image
          key={current.url}
          src={imageUrl(current.url, 1400)}
          alt={current.alt || name}
          fill
          preload={preload && index === 0}
          sizes={sizes}
          draggable={false}
          className={cn("ease-out", contain ? "object-contain p-4 sm:p-6" : "object-cover", !swipe.dragX && "transition-transform duration-200")}
          style={
            swipe.dragX
              ? { transform: `translateX(${swipe.dragX}px)` }
              : zoom
                ? { transform: "scale(1.8)", transformOrigin: `${zoom.x}% ${zoom.y}%` }
                : undefined
          }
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
        <ul
          ref={thumbsRef}
          className={cn(
            "relative gap-2 sm:gap-3",
            scrollThumbs
              ? "flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0"
              : "grid grid-cols-5",
          )}
        >
          {images.map((img, i) => (
            <li key={img.url} className={cn(scrollThumbs && "w-[22%] shrink-0 snap-start sm:w-auto")}>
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
                <Image src={imageUrl(img.url, 240)} alt="" fill sizes="120px" draggable={false} className={contain ? "object-contain p-1.5" : "object-cover"} />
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
