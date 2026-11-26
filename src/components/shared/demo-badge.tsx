import { cn } from "@/lib/utils";

/** Small pill marking sample/demo content. */
export function DemoBadge({ label = "Sample", className }: { label?: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-sm border border-line bg-ink/70 px-1.5 font-heading text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted backdrop-blur-sm",
        className,
      )}
    >
      {label}
    </span>
  );
}
