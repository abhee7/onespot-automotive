"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { useInViewOnce } from "@/components/motion/in-view";
import { cn } from "@/lib/utils";

type RevealProps = {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
};

/**
 * Fade + slide-in on scroll, in CSS (`.reveal` in globals.css). It starts hidden, so `data-reveal` lets globals.css
 * show it straight away for reduced-motion users and without JavaScript.
 * Not for content above the fold: use the `animate-rise` class there.
 */
export function Reveal({ children, delay = 0, y = 20, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useInViewOnce(ref);
  return (
    <div ref={ref} data-reveal="" className={cn("reveal", className)} style={{ "--reveal-y": `${y}px`, "--reveal-delay": `${delay}s` } as CSSProperties}>
      {children}
    </div>
  );
}