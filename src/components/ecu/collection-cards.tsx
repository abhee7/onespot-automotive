import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { visibleLines } from "@/lib/ecu/compat";
import { FUELX, LINES } from "@/lib/ecu/families";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { getFuelxCatalog } from "@/services/fuelx";
import { getPowertronicCatalog } from "@/services/powertronic";

/** The two separate Race Dynamics collections of "ECU & Fuel Management". Counts and products come from the database. */
export async function EcuCollectionCards() {
  const [pt, fuelx] = await Promise.all([getPowertronicCatalog(), getFuelxCatalog()]);
  const cards = [
    {
      name: "PowerTRONIC",
      kicker: "Piggyback ECU",
      text: "Race Dynamics' piggyback ECU, listed by motorcycle and model year. The V3 or V4 generation is shown only where it is verified.",
      href: POWERTRONIC.listPath,
      count: pt.totalRecords,
      products: [POWERTRONIC.productName, ...POWERTRONIC.accessories.map((a) => a.name)],
    },
    {
      name: FUELX.name,
      kicker: "Fuel management",
      text: "Race Dynamics' plug-in fuel-injection optimisers, with their own compatibility for each motorcycle, configuration and year.",
      href: FUELX.listPath,
      count: fuelx.length,
      products: visibleLines(fuelx).map((l) => LINES[l].name),
    },
  ].filter((c) => c.count > 0);
  if (!cards.length) return null;

  return (
    <section aria-label="Race Dynamics collections" className="section-y-sm border-b border-line bg-ink-2">
      <div className="container-x">
        <ul className={cn("grid gap-5", cards.length > 1 && "lg:grid-cols-2")}>
          {cards.map((c) => (
            <li key={c.name} className="card-surface card-link group relative flex flex-col p-6 sm:p-9">
              <p className="type-small text-text-muted">{c.kicker}</p>
              <h2 className="display type-h2 mt-2">
                <Link
                  href={c.href}
                  className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand"
                >
                  {c.name}
                </Link>
              </h2>
              <p className="type-body mt-4 max-w-xl text-text-muted">{c.text}</p>
              {c.products.length > 0 && (
                <ul className="mt-6 border-t border-line">
                  {c.products.map((p) => (
                    <li key={p} className="border-b border-line py-2.5 text-[0.9375rem]">
                      {p}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-auto flex items-center gap-2 pt-8 font-heading text-[0.9375rem] font-medium">
                <span>
                  <span className="tabular-nums">{c.count}</span> motorcycle listings
                </span>
                <ArrowRight className="size-4 text-brand transition-transform duration-300 ease-out-expo group-hover:translate-x-1" aria-hidden="true" />
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
