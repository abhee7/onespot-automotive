import { Cpu } from "lucide-react";
import { generationLabel, type EcuGeneration } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { GENERATION_CLASS } from "./shared";

/** ECU generation pill. Only a verified generation (V3/V4) is named; anything else reads "To be confirmed". */
export function GenerationBadge({ generation, className }: { generation: EcuGeneration | null; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1 font-heading text-[10px] font-semibold uppercase tracking-[0.14em]",
        generation ? GENERATION_CLASS.verified : GENERATION_CLASS.pending,
        className,
      )}
    >
      <Cpu className="size-3.5" aria-hidden="true" />
      <span className="sr-only">ECU generation: </span>
      {generation ? generationLabel(generation) : "Generation to be confirmed"}
    </span>
  );
}
