"use client";

import { useRef } from "react";

/**
 * For a dialog or sheet that is opened from code instead of by a `<Trigger>`: without one, closing it drops the keyboard
 * focus at the top of the page. Spread the result on `DialogContent` or `SheetContent`; the focus then goes back to
 * whatever had it when the dialog opened, as long as that is still on the page.
 */
export function useReturnFocus() {
  const from = useRef<HTMLElement | null>(null);
  return {
    // runs just before the focus moves into the dialog
    onOpenAutoFocus: () => {
      from.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    },
    onCloseAutoFocus: (e: Event) => {
      if (!from.current?.isConnected) return;
      e.preventDefault();
      from.current.focus({ preventScroll: true });
    },
  };
}
