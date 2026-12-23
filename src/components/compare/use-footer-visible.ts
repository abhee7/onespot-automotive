"use client";

import { useEffect, useState } from "react";

/** True while the site footer is on screen. Bars fixed to the bottom step aside then, so they never cover it. */
export function useFooterVisible(enabled = true): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const footer = enabled ? [...document.querySelectorAll("footer")].at(-1) : null;
    if (!footer) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(footer);
    return () => io.disconnect();
  }, [enabled]);
  return enabled && visible;
}
