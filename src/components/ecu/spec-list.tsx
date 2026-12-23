import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

export type SpecRow = { label: string; value: string; /** official page the value comes from */ sourceUrl?: string };

/** Two-column data sheet used on the PowerTRONIC and FuelX pages. */
export function SpecList({ rows, className }: { rows: SpecRow[]; className?: string }) {
  return (
    <dl className={cn("border-t border-line", className)}>
      {rows.map((r, i) => (
        <div key={`${r.label}-${i}`} className="grid gap-x-8 gap-y-1 border-b border-line py-3.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <dt className="text-[0.9375rem] text-text-muted">{r.label}</dt>
          <dd className="break-words text-[0.9375rem] leading-relaxed">
            {r.value}
            {r.sourceUrl && (
              <a
                href={r.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="-my-3 ml-1 inline-flex size-11 items-center justify-center rounded-lg align-middle text-text-muted transition-colors hover:text-white"
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                <span className="sr-only">Source: Race Dynamics (opens in a new tab)</span>
              </a>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
