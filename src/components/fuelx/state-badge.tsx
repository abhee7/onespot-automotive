import { StatusBadge } from "@/components/powertronic/status-badge";
import { COMPAT_LABEL, type CompatState } from "@/lib/ecu/compat";

const TONE = { verified: "verified", confirm: "pending", unsupported: "unavailable" } as const;

/** FuelX status pill: same design as PowerTRONIC, FuelX wording. */
export function StateBadge({ state, className }: { state: CompatState; className?: string }) {
  return <StatusBadge view={{ label: COMPAT_LABEL[state], tone: TONE[state] }} className={className} />;
}