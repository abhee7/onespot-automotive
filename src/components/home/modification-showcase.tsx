import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/shared/demo-badge";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { imageUrl } from "@/lib/format";
import type { ModificationDTO } from "@/types";

export function ModificationShowcase({ mods }: { mods: ModificationDTO[] }) {
  if (mods.length === 0) return null;
  const [lead, ...rest] = mods;
  return (
    <section aria-label="Modification showcase" className="py-20 sm:py-28">
      <div className="container-x">
        <Reveal>
          <SectionHeading
            eyebrow="Modifications"
            title="Built, not bought"
            description="Precision builds and custom work, installed with care. Sample builds are shown for presentation."
            action={{ href: "/our-work", label: "See our work" }}
          />
        </Reveal>

        <Reveal className="mt-12" delay={0.05}>
          <Link
            href={`/modifications/${lead.slug}`}
            className="group relative grid overflow-hidden rounded-md border border-line bg-surface lg:grid-cols-[1.6fr_1fr]"
          >
            <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[520px]">
              <Image
                src={imageUrl(lead.coverImage, 1600)}
                alt={`${lead.title} — ${lead.bikeMake} ${lead.bikeModel}`}
                fill
                sizes="(min-width: 1024px) 60vw, 100vw"
                className="object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
              />
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink/50 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:to-surface/40" />
              {lead.isSample && <DemoBadge label="Sample build" className="absolute left-4 top-4" />}
            </div>
            <div className="flex flex-col justify-between gap-10 p-6 sm:p-10">
              <div>
                <p className="eyebrow">{lead.buildType}</p>
                <h3 className="display mt-5 text-3xl sm:text-4xl">{lead.title}</h3>
                <p className="mt-3 font-heading text-sm uppercase tracking-[0.14em] text-text-muted">
                  {lead.bikeMake} {lead.bikeModel}
                </p>
                <p className="mt-6 text-sm leading-relaxed text-text-muted sm:text-base">{lead.summary}</p>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-5">
                {lead.durationDays ? (
                  <span className="inline-flex items-center gap-2 text-xs text-text-muted">
                    <Clock className="size-3.5" aria-hidden="true" />
                    {lead.durationDays} {lead.durationDays === 1 ? "day" : "days"}
                  </span>
                ) : (
                  <span />
                )}
                <span className="inline-flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors group-hover:text-brand">
                  View build <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </div>
          </Link>
        </Reveal>

        {rest.length > 0 && (
          <ul className="scrollbar-none mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 sm:mt-6 lg:grid lg:grid-cols-3 lg:overflow-visible">
            {rest.slice(0, 3).map((m) => (
              <li key={m.id} className="w-[78%] shrink-0 snap-start sm:w-[46%] lg:w-auto">
                <Link
                  href={`/modifications/${m.slug}`}
                  className="group relative block aspect-[4/3] overflow-hidden rounded-md border border-line bg-surface"
                >
                  <Image
                    src={imageUrl(m.coverImage, 900)}
                    alt={`${m.title} — ${m.bikeMake} ${m.bikeModel}`}
                    fill
                    sizes="(min-width: 1024px) 33vw, 80vw"
                    className="object-cover transition duration-700 ease-out group-hover:scale-[1.04]"
                  />
                  <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
                    <div>
                      <p className="font-heading text-[11px] font-medium uppercase tracking-[0.18em] text-brand">{m.buildType}</p>
                      <h3 className="mt-1 font-heading text-lg font-bold uppercase leading-tight tracking-tight">{m.title}</h3>
                      <p className="mt-1 text-xs text-white/70">
                        {m.bikeMake} {m.bikeModel}
                      </p>
                    </div>
                    <ArrowUpRight className="size-5 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild variant="outline-light" size="lg">
            <Link href="/modifications">All modifications</Link>
          </Button>
          <Button asChild variant="brand" size="lg">
            <Link href="/our-work">
              Our work <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
