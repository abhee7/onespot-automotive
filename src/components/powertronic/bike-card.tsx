import Link from "next/link";
import { ArrowRight, Cpu } from "lucide-react";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import type { MotorcyclePowertronicMatch } from "@/services/powertronic";
import { collectionHref } from "./collection";
import { UNKNOWN_YEAR, selectorHref } from "./shared";
import { StatusBadge } from "./status-badge";

/** Compact PowerTRONIC card for a Shop by Bike year page. Render only when `matches` is non-empty. */
export function PowertronicBikeCard({ matches, year }: { matches: MotorcyclePowertronicMatch[]; year: number }) {
  if (!matches.length) return null;
  return (
    <section aria-labelledby="pt-bike-card-title" className="border-b border-line">
      <div className="container-x py-6">
        <div className="relative overflow-hidden rounded-md border border-line bg-surface">
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-brand" />
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-sm border border-line bg-ink text-brand">
                <Cpu className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-heading text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">Performance electronics</p>
                <h2 id="pt-bike-card-title" className="mt-1 font-heading text-lg font-bold uppercase tracking-tight sm:text-xl">
                  Race Dynamics {POWERTRONIC.productName}
                </h2>
                <ul className="mt-3 space-y-2">
                  {matches.map((m) => {
                    const records = m.covering.length ? m.covering : m.unspecified;
                    return records.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                        <StatusBadge view={r.view} />
                        <span className="text-text-muted">
                          {m.model.name} · <span className="tabular-nums">{r.yearLabel}</span>
                        </span>
                      </li>
                    ));
                  })}
                </ul>
              </div>
            </div>
            {(() => {
              const m = matches.find((x) => x.covering.length) ?? matches[0];
              const y = m.covering.length ? year : UNKNOWN_YEAR;
              return (
                <div className="flex shrink-0 flex-col gap-2 self-start sm:flex-row lg:self-auto">
                  <Link
                    href={collectionHref({ make: m.manufacturer.slug, model: m.model.key, year: m.covering.length ? year : null })}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-brand px-5 font-heading text-sm font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-brand-hover"
                  >
                    View PowerTRONIC listing <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href={selectorHref(m.manufacturer.slug, m.model.key, y)}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line px-5 font-heading text-sm font-semibold uppercase tracking-[0.12em] transition-colors hover:border-white"
                  >
                    Check compatibility
                  </Link>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </section>
  );
}
