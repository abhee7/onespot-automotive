"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { LightboxDialog, useSwipe } from "@/components/modifications/lightbox-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ImageDTO } from "@/types";

type Props = {
  images: ImageDTO[];
  name: string;
  discount?: number | null;
  /** Both show the whole photo on the light plinth. "contain" adds a margin around it, for hardware shot edge to edge. */
  fit?: "cover" | "contain";
  /** `sizes` for the main image. The default asks for more than the two-column width, so the 1.8x hover zoom stays sharp. */
  sizes?: string;
  /** Preload the first image. Only for a gallery that is the page's main (above the fold) image. */
  preload?: boolean;
};

export function ProductGallery({ images, name, discount, fit = "cover", sizes = "(min-width: 1024px) 90vw, 100vw", preload = true }: Props) {
  const [active, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  // the first photo paints at once; later ones fade in, and their neighbour is fetched early
  const [changed, setChanged] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const thumbsRef = useRef<HTMLUListElement>(null);
  const count = images.length;
  const index = Math.min(active, Math.max(count - 1, 0));
  const show = (next: number) => {
    if (next === index) return;
    setChanged(true);
    setIndex(next);
  };
  const go = (d: number) => show((index + d + count) % count);
  const swipe = useSwipe(go, { enabled: count > 1 });

  // keep the active thumbnail visible in the horizontally scrolling strip (scrolls the strip only, never the page)
  useEffect(() => {
    const list = thumbsRef.current;
    const item = list?.children[index] as HTMLElement | undefined;
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const left = item.offsetLeft;
    const right = left + item.offsetWidth;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (left < list.scrollLeft) list.scrollTo({ left, behavior });
    else if (right > list.scrollLeft + list.clientWidth) list.scrollTo({ left: right - list.clientWidth, behavior });
  }, [index]);

  if (count === 0) {
    return (
      <div className="space-y-3">
        <div className="relative aspect-square overflow-hidden rounded-panel border border-line bg-surface max-lg:aspect-[4/3]">
          <ImagePlaceholder />
        </div>
        <p className="text-sm text-text-muted">Photos coming soon. Ask us on WhatsApp if you would like pictures before you order.</p>
      </div>
    );
  }
  const current = images[index];
  const next = images[(index + 1) % count];
  const photoClass = cn("object-contain", fit === "contain" && "p-4 sm:p-8");

  return (
    <div
      className="space-y-3 rounded-panel sm:space-y-4"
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
        className="group relative isolate aspect-square touch-pan-y select-none overflow-hidden rounded-panel bg-(--plinth)"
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
          className="absolute inset-0 z-[1] cursor-zoom-in rounded-panel focus-visible:-outline-offset-4"
        />
        {loaded && next.url !== current.url && (
          <Image
            key={`next-${next.url}`}
            src={imageUrl(next.url, 1400)}
            alt=""
            aria-hidden="true"
            fill
            loading="eager"
            fetchPriority="low"
            sizes={sizes}
            className={cn(photoClass, "opacity-0")}
          />
        )}
        {/* The blend sits on the fading layer: inside it, the photo's white background would flash */}
        <div key={current.url} className={cn("absolute inset-0 mix-blend-multiply", changed && "animate-in fade-in-0 duration-200")}>
          <Image
            src={imageUrl(current.url, 1400)}
            alt={current.alt || name}
            fill
            preload={preload && index === 0 && !changed}
            loading={changed ? "eager" : undefined}
            sizes={sizes}
            draggable={false}
            onLoad={() => setLoaded(true)}
            className={cn(photoClass, "ease-out", !swipe.dragX && "transition-transform duration-200")}
            style={
              swipe.dragX
                ? { transform: `translateX(${swipe.dragX}px)` }
                : zoom
                  ? { transform: "scale(1.8)", transformOrigin: `${zoom.x}% ${zoom.y}%` }
                  : undefined
            }
          />
        </div>
        {discount ? (
          <Badge variant="brand" className="pointer-events-none absolute left-4 top-4 z-[2] tabular-nums">
            {discount}% off
          </Badge>
        ) : null}
        <span className="pointer-events-none absolute bottom-3 right-3 z-[2] flex size-11 items-center justify-center rounded-full bg-ink/85 text-white transition-colors group-hover:text-brand sm:bottom-4 sm:right-4">
          <Expand className="size-[18px]" aria-hidden="true" />
        </span>
        {count > 1 && (
          <>
            <Button
              type="button"
              variant="glass"
              size="icon-touch"
              onClick={() => go(-1)}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 z-[2] -mt-[22px] rounded-full bg-ink/85 max-sm:hidden sm:left-4"
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              variant="glass"
              size="icon-touch"
              onClick={() => go(1)}
              aria-label="Next image"
              className="absolute right-3 top-1/2 z-[2] -mt-[22px] rounded-full bg-ink/85 max-sm:hidden sm:right-4"
            >
              <ChevronRight />
            </Button>
            <p aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 z-[2] rounded-full bg-ink/85 px-3 py-1.5 text-[0.8125rem] tabular-nums sm:bottom-4 sm:left-4">
              {index + 1} / {count}
            </p>
          </>
        )}
        <p className="sr-only" aria-live="polite">
          Image {index + 1} of {count}
        </p>
      </div>

      {count > 1 && (
        <ul ref={thumbsRef} className="scrollbar-none relative flex snap-x gap-2.5 overflow-x-auto overscroll-x-contain sm:gap-3">
          {images.map((img, i) => (
            <li key={img.url} className="w-[4.5rem] shrink-0 snap-start sm:w-24">
              <button
                type="button"
                onClick={() => show(i)}
                aria-label={`Show image ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "relative isolate block aspect-square w-full overflow-hidden rounded-lg border-2 bg-(--plinth) transition-[border-color,opacity] focus-visible:-outline-offset-2",
                  i === index ? "border-brand" : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <Image src={imageUrl(img.url, 240)} alt="" fill sizes="96px" draggable={false} className="object-contain p-1 mix-blend-multiply" />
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
          if (i !== null) show(i);
        }}
        title={`${name} image viewer`}
      />
    </div>
  );
}
