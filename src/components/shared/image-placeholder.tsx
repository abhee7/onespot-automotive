import { Camera } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Neutral tile shown when a public product has no Onespot-hosted image yet.
 * Fills its (relative) parent; never renders a broken <img>.
 */
export function ImagePlaceholder({
  label = "Photo coming soon",
  compact = false,
  className,
}: {
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-surface via-surface to-surface-2 px-3 text-center text-text-muted",
        className,
      )}
    >
      <Camera className={compact ? "size-6" : "size-9"} strokeWidth={1.25} aria-hidden="true" />
      <span className={cn("font-heading", compact ? "text-xs" : "text-sm")}>{label}</span>
    </div>
  );
}
