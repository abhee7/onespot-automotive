"use client";

import { useState } from "react";
import { X } from "lucide-react";

/** Slim notice above the header. The text comes from Admin > Settings; dismissing it lasts until the next page load. */
export function AnnouncementBar({ text }: { text: string }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || !text.trim()) return null;
  return (
    // data-announcement: the homepage hero takes the bar into account in its height
    <div data-announcement="" role="region" aria-label="Announcement" className="relative z-50 border-b border-line bg-surface">
      <div className="container-x flex min-h-9 items-center justify-center py-1.5 pr-14 sm:px-16">
        <p className="text-[0.8125rem] leading-snug text-white/90 sm:text-center">{text}</p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="absolute right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-text-muted transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:bg-surface-2 hover:text-white sm:right-6"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
