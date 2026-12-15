"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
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
          <figure
            className="relative mx-auto h-[calc(100dvh-7rem)] w-full max-w-6xl touch-pan-y select-none"
            {...swipe.handlers}
          >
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
