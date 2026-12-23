import type { ReactNode } from "react";
import { InView } from "@/components/motion/in-view";
import { cn } from "@/lib/utils";

/**
 * Photo that fades in and settles from a slight zoom the first time it is scrolled to. The frame itself is always
 * there and sized by `className` (an aspect ratio or a height), so nothing moves around it.
 * Children fill the frame: `next/image` with `fill`, or <MediaFrame ratio="fill">. Not for the first screen.
 */
export function ImageReveal({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <InView className={cn("relative isolate overflow-hidden bg-surface", className)}>
      <div
        data-reveal=""
        className="absolute inset-0 transform-[scale(1.06)] opacity-0 transition-[opacity,transform] duration-1000 ease-out-expo group-data-inview/inview:transform-none group-data-inview/inview:opacity-100"
      >
        {children}
      </div>
    </InView>
  );
}
