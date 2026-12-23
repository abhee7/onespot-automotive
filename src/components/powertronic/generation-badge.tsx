import { Cpu } from "lucide-react";
import { generationLabel, type EcuGeneration } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { GENERATION_CLASS } from "./shared";
import { ECU_BADGE } from "./status-badge";

/** ECU generation pill. Only a verified generation (V3/V4) is named; anything else reads "To be confirmed". */
export function GenerationBadge({ generation, className }: { generation: EcuGeneration | null; className?: string }) {
  return (
    <span className={cn(ECU_BADGE, generation ? GENERATION_CLASS.verified : GENERATION_CLASS.pending, className)}>
      <Cpu className="size-4 shrink-0" aria-hidden="true" />
      <span className="sr-only">ECU generation: </span>
      {generation ? generationLabel(generation) : "Generation to be confirmed"}
    </span>
  );
}
