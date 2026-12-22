import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TechGrid } from "@/components/powertronic/tech-art";
import { visibleLines } from "@/lib/ecu/compat";
import { FUELX, LINES } from "@/lib/ecu/families";
import { POWERTRONIC } from "@/lib/powertronic/constants";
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
    <section aria-label="Race Dynamics collections" className="border-b border-line">
      <div className="container-x py-12 sm:py-16">
        <ul className="grid gap-4 lg:grid-cols-2">
          {cards.map((c) => (
            <li key={c.name} className="relative isolate overflow-hidden rounded-md border border-line bg-surface transition-colors hover:border-brand">
              <TechGrid />
              <div className="flex h-full flex-col p-6 sm:p-9">
                <p className="eyebrow">{c.kicker}</p>
                <h2 className="display mt-4 text-4xl sm:text-5xl">
                  <Link href={c.href} className="after:absolute after:inset-0">
                    {c.name}
                  </Link>
                </h2>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-text-muted">{c.text}</p>
                {c.products.length > 0 && <p className="mt-4 text-sm">{c.products.join(" · ")}</p>}
                <p className="mt-auto flex items-center gap-2 pt-8 font-heading text-sm font-semibold uppercase tracking-[0.12em] text-brand">
                  <span className="tabular-nums">{c.count}</span> motorcycle listings <ArrowRight className="size-4" aria-hidden="true" />
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}