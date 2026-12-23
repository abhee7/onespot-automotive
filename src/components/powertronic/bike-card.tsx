import Link from "next/link";
import { ArrowRight, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import type { MotorcyclePowertronicMatch } from "@/services/powertronic";
import { collectionHref } from "./collection";
import { UNKNOWN_YEAR, selectorHref } from "./shared";
import { StatusBadge } from "./status-badge";

/** Compact PowerTRONIC card for a Shop by Bike year page. Render only when `matches` is non-empty. */
export function PowertronicBikeCard({ matches, year }: { matches: MotorcyclePowertronicMatch[]; year: number }) {
  if (!matches.length) return null;
  const main = matches.find((x) => x.covering.length) ?? matches[0];
  const covers = main.covering.length > 0;
  return (
    <section aria-labelledby="pt-bike-card-title" className="container-x pt-8 sm:pt-10">
      <div className="card-surface flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-5">
          <Cpu className="mt-1 size-7 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h2 id="pt-bike-card-title" className="type-h4">
              Race Dynamics {POWERTRONIC.productName}
            </h2>
            <ul className="mt-3 space-y-2.5">
              {matches.map((m) =>
                (m.covering.length ? m.covering : m.unspecified).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9375rem]">
                    <span>
                      {m.model.name} <span className="tabular-nums text-text-muted">({r.yearLabel})</span>
                    </span>
                    <StatusBadge view={r.view} />
                  </li>
                )),
              )}
            </ul>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <Button asChild variant="surface" size="lg">
            <Link href={collectionHref({ make: main.manufacturer.slug, model: main.model.key, year: covers ? year : null })}>
              View listing <ArrowRight data-icon="inline-end" />
              <span className="sr-only">: PowerTRONIC</span>
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link href={selectorHref(main.manufacturer.slug, main.model.key, covers ? year : UNKNOWN_YEAR)}>Check compatibility</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
