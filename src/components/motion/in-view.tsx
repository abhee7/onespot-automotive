"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef, type RefObject } from "react";
import { cn } from "@/lib/utils";

type InViewProps = ComponentPropsWithoutRef<"div"> & {
  as?: "div" | "ul" | "ol" | "dl";
};

/** Sets `data-inview` on the element once, when it first scrolls into view. */
export function useInViewOnce(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        el.setAttribute("data-inview", "");
        observer.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
}

/**
 * Sets `data-inview` on itself once, when it first scrolls into view. All the motion is CSS that reacts to it with
 * the `group-data-inview/inview:` variant, so nothing re-renders and children stay server components.
 * An element that starts hidden inside it needs `data-reveal`: globals.css then shows it without JavaScript and with
 * reduced motion. Use <ImageReveal> or <RevealGroup> rather than this directly, and don't nest them.
 */
export function InView({ as = "div", className, ...props }: InViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  // the tags allowed in `as` take the same props; "div" stands in for them in the types
  const Tag = as as "div";
  useInViewOnce(ref);

  return <Tag ref={ref} className={cn("group/inview", className)} {...props} />;
}
