import { BadgeCheck, CircleDashed, CircleSlash } from "lucide-react";
import type { CustomerFitmentView } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { TONE_CLASS } from "./shared";

const ICON = { verified: BadgeCheck, pending: CircleDashed, unavailable: CircleSlash } as const;

/** Customer status pill — label and tone come only from customerFitmentView(). */
export function StatusBadge({ view, className }: { view: Pick<CustomerFitmentView, "label" | "tone">; className?: string }) {
  const Icon = ICON[view.tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1 font-heading text-[10px] font-semibold uppercase tracking-[0.14em]",
        TONE_CLASS[view.tone],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {view.label}
    </span>
  );
}
