import { BadgeCheck, CircleDashed, CircleSlash } from "lucide-react";
import type { CustomerFitmentView } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { TONE_CLASS } from "./shared";

const ICON = { verified: BadgeCheck, pending: CircleDashed, unavailable: CircleSlash } as const;

/** Shape shared by the compatibility, generation and product badges of the ECU pages. */
export const ECU_BADGE = "inline-flex min-h-7 w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 font-heading text-[0.8125rem] font-medium leading-5";

/** Customer status pill — label and tone come only from customerFitmentView(). */
export function StatusBadge({ view, className }: { view: Pick<CustomerFitmentView, "label" | "tone">; className?: string }) {
  const Icon = ICON[view.tone];
  return (
    <span className={cn(ECU_BADGE, TONE_CLASS[view.tone], className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {view.label}
    </span>
  );
}
