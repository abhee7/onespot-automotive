"use client";

import { useState } from "react";
import { X } from "lucide-react";

export function AnnouncementBar({ text }: { text: string }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || !text.trim()) return null;
  return (
    <div role="region" aria-label="Announcement" className="relative z-50 border-b border-line bg-surface">
      <div className="container-x flex min-h-9 items-center justify-center py-2 pr-8 text-center">
        <p className="font-heading text-[11px] font-medium uppercase leading-snug tracking-[0.16em] text-text-muted sm:text-xs">
          <span aria-hidden="true" className="mr-2 inline-block size-1.5 rounded-full bg-brand align-middle" />
          {text}
        </p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm p-1 text-text-muted transition-colors hover:text-white sm:right-6"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
