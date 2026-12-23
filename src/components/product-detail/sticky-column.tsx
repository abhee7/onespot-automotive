"use client";

import { useEffect, useRef, type ReactNode } from "react";

const HEADER = 104; // sticky site header plus a gap
const GAP = 24;

/**
 * Column that stays on screen from `lg`. A column taller than the window sticks with its bottom edge visible instead of
 * its top, so its last controls can always be reached by scrolling.
 */
export function StickyColumn({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      el.style.top = `${Math.min(HEADER, window.innerHeight - el.offsetHeight - GAP)}px`;
    };
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
  }, []);
  return (
    <div ref={ref} className={`lg:sticky lg:top-26 lg:self-start ${className ?? ""}`}>
      {children}
    </div>
  );
}
