"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useReturnFocus } from "@/components/shared/use-return-focus";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

export type LightboxImage = { url: string; alt: string; caption?: string };

type Props = {
  images: LightboxImage[];
  index: number | null;
  onIndexChange: (i: number | null) => void;
  title?: string;
};

type SwipeStart = { id: number; x: number; y: number; axis: "x" | "y" | null };

/**
 * Horizontal swipe for touch / pen pointers. Pair the returned handlers with `touch-action: pan-y` on the element
 * so a vertical drag still scrolls the page (the browser then cancels the pointer) while a horizontal drag is ours.
 * Mouse pointers are ignored: they keep hover zoom, buttons and the keyboard.
 *
 * `dragX` is the live horizontal offset while a swipe is in progress (0 otherwise), for visual feedback.
 * Call `wasSwipe()` from a click handler on the same surface to ignore the click a swipe can produce.
 */
export function useSwipe(onSwipe: (direction: 1 | -1) => void, { enabled = true, threshold = 40 } = {}) {
  const start = useRef<SwipeStart | null>(null);
  const swipedAt = useRef(0);
  const [dragX, setDragX] = useState(0);

  const end = () => {
    start.current = null;
    setDragX(0);
  };

  const handlers = {
    onPointerDown(e: ReactPointerEvent<HTMLElement>) {
      if (!enabled || e.pointerType === "mouse" || !e.isPrimary) return;
      start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null };
    },
    onPointerMove(e: ReactPointerEvent<HTMLElement>) {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (!s.axis && Math.hypot(dx, dy) > 8) s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (s.axis === "x") setDragX(dx);
    },
    onPointerUp(e: ReactPointerEvent<HTMLElement>) {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x;
      end();
      if (s.axis === "x" && Math.abs(dx) >= threshold) {
        swipedAt.current = performance.now();
        onSwipe(dx < 0 ? 1 : -1);
      }
    },
    onPointerCancel: end,
  };

  const wasSwipe = () => {
    const recent = performance.now() - swipedAt.current < 400;
    swipedAt.current = 0;
    return recent;
  };

  return { handlers, dragX, wasSwipe };
}

/** Accessible image lightbox: Esc closes, arrow keys / buttons / swipe navigate, focus is trapped by Radix. */
export function LightboxDialog({ images, index, onIndexChange, title = "Image viewer" }: Props) {
  const open = index !== null;
  const current = index !== null ? images[index] : null;
  const count = images.length;

  function step(d: number) {
    if (index === null || count === 0) return;
    onIndexChange((index + d + count) % count);
  }

  const swipe = useSwipe(step, { enabled: count > 1 });
  const returnFocus = useReturnFocus();

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onIndexChange(null)}>
      <DialogContent
        {...returnFocus}
        showCloseButton={false}
        className="left-0 top-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-ink/97 p-0 ring-0 sm:max-w-none"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">
          {current ? `Image ${index! + 1} of ${count}: ${current.alt}` : "Image"}
        </DialogDescription>

        <div className="flex h-16 shrink-0 items-center justify-between gap-4 px-4 sm:px-8">
          <p className="min-w-0 text-sm text-text-muted">
            <span className="tabular-nums text-white">
              {index !== null ? index + 1 : 0} / {count}
            </span>
          </p>
          <DialogClose asChild>
            <Button type="button" variant="glass" size="icon-touch" className="rounded-full" aria-label="Close image viewer">
              <X />
            </Button>
          </DialogClose>
        </div>

        <div className="relative min-h-0 flex-1">
          {current && (
            <figure className="absolute inset-0 touch-pan-y select-none sm:inset-x-24" {...swipe.handlers}>
              <Image
                key={current.url}
                src={imageUrl(current.url, 1800)}
                alt={current.alt}
                fill
                sizes="100vw"
                draggable={false}
                className="object-contain"
                style={swipe.dragX ? { transform: `translateX(${swipe.dragX}px)` } : undefined}
                loading="eager"
              />
            </figure>
          )}
          {count > 1 && (
            <>
              <Button
                type="button"
                variant="glass"
                size="icon-touch"
                onClick={() => step(-1)}
                aria-label="Previous image"
                className="absolute left-4 top-1/2 -mt-[22px] rounded-full sm:left-8"
              >
                <ChevronLeft />
              </Button>
              <Button
                type="button"
                variant="glass"
                size="icon-touch"
                onClick={() => step(1)}
                aria-label="Next image"
                className="absolute right-4 top-1/2 -mt-[22px] rounded-full sm:right-8"
              >
                <ChevronRight />
              </Button>
            </>
          )}
        </div>

        <div className="shrink-0 px-4 py-4 sm:px-8">
          {current?.caption && <p className="mx-auto max-w-3xl text-center text-sm text-white/85">{current.caption}</p>}
          {count > 1 && count <= 12 && (
            <ul className={cn("mx-auto hidden w-fit gap-2 sm:flex", current?.caption && "mt-4")}>
              {images.map((img, i) => (
                <li key={`${img.url}-${i}`}>
                  <button
                    type="button"
                    onClick={() => onIndexChange(i)}
                    aria-label={`Show image ${i + 1}`}
                    aria-current={i === index}
                    className={cn(
                      "relative block size-14 overflow-hidden rounded-lg border-2 bg-surface transition-[border-color,opacity]",
                      i === index ? "border-brand" : "border-transparent opacity-60 hover:opacity-100",
                    )}
                  >
                    <Image src={imageUrl(img.url, 160)} alt="" fill sizes="56px" className="object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
