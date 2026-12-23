import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Small label marking sample/demo content. */
export function DemoBadge({ label = "Sample", className }: { label?: string; className?: string }) {
  return (
    <Badge variant="neutral" className={cn("text-text-muted", className)}>
      {label}
    </Badge>
  );
}
