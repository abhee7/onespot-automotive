import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { NO_RETURNS_PATH } from "@/content/policies";
import { cn } from "@/lib/utils";

/**
 * Shown on ECU (PowerTRONIC, FuelX), wiring and other electrical product pages: check compatibility, have it installed
 * by a qualified technician. It does not take away remedies for a defective, damaged or wrongly supplied part.
 */
export function ElectricalWarning({ motorcycle, className }: { motorcycle?: string; className?: string }) {
  return (
    <aside aria-labelledby="electrical-warning-title" className={cn("mt-6 rounded-card border border-warning/40 bg-warning/[0.07] p-5", className)}>
      <h2 id="electrical-warning-title" className="type-h4 flex items-start gap-2.5 text-warning">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        Check compatibility before you order
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-relaxed text-white/85 marker:text-warning">
        <li>
          {motorcycle ? (
            <>
              This part is made for <strong className="font-semibold text-white">{motorcycle}</strong>. Check your motorcycle&apos;s make, model, variant
              and manufacturing year match exactly.
            </>
          ) : (
            "Check that this part matches your motorcycle's make, model, variant and manufacturing year."
          )}
        </li>
        <li>We recommend installation and tuning by a qualified technician. Fitting at our Pune workshop is available on request.</li>
        <li>Improper installation, wiring changes or misuse can damage the part or your motorcycle, and that damage is not eligible for a remedy from us.</li>
      </ul>
      <p className="mt-4 border-t border-warning/20 pt-4 text-sm leading-relaxed text-text-muted">
        Like all our parts, electrical and ECU parts are not returnable for change of mind or wrong selection. If a part arrives damaged, defective or wrongly supplied, you
        can still report it for a replacement, repair or refund after we check it.{" "}
        <Link href={NO_RETURNS_PATH} className="text-white underline underline-offset-4 hover:text-brand">
          Read the policy
        </Link>
        .
      </p>
    </aside>
  );
}
