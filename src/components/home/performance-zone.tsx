import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { performanceLinks, toNavCategories } from "@/components/layout/nav-config";
import { ArrowLink } from "@/components/shared/arrow-link";
import { MediaFrame } from "@/components/shared/media-frame";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import type { CategoryDTO } from "@/types";

const PHOTO = "https://images.unsplash.com/photo-1632677017141-7ea71b0a1a24";

/** PowerTRONIC, FuelX and the performance categories that exist in the database, as a large typographic list beside a photo. */
export function PerformanceZone({ categories }: { categories: CategoryDTO[] }) {
  const links = performanceLinks(toNavCategories(categories));
  return (
    <Section aria-labelledby="performance-title" containerClassName="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <Reveal className="h-full">
        <MediaFrame
          src={PHOTO}
          alt="Close-up of the headlight and tank of an orange motorcycle against a dark background"
          sizes="(min-width: 1440px) 540px, (min-width: 1024px) 40vw, 100vw"
          ratio="4/3"
          className="h-full lg:aspect-auto lg:min-h-[36rem]"
          imageClassName="object-[center_30%]"
        />
      </Reveal>
      <div className="flex flex-col">
        <Reveal>
          <p className="eyebrow mb-4">Performance zone</p>
          <h2 id="performance-title" className="display type-h1">
            Tune the way it pulls
          </h2>
          <p className="type-body mt-5 max-w-xl text-text-muted">
            ECUs, fuel tuning and performance parts. PowerTRONIC and FuelX units are listed motorcycle by motorcycle, so look for your model and
            year before you choose.
          </p>
        </Reveal>
        <ul className="mt-8 border-t border-line lg:mt-12">
          {links.map((l) => (
            <li key={l.href} className="border-b border-line">
              <Link href={l.href} className="group flex items-center justify-between gap-6 py-5 sm:py-6">
                <span className="min-w-0">
                  <span className="block font-heading text-xl font-semibold leading-tight tracking-[-0.02em] transition-colors group-hover:text-brand sm:text-[1.75rem]">
                    {l.label}
                  </span>
                  <span className="type-small mt-1.5 block text-text-muted">{l.text}</span>
                </span>
                <span className="flex shrink-0 items-center gap-5">
                  {!!l.count && <span className="type-label tabular-nums text-text-muted">{l.count} products</span>}
                  <ArrowRight
                    className="size-6 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-5">
          <ArrowLink href={POWERTRONIC.pagePath} tone="brand">
            PowerTRONIC guide, with the map switch and quickshifter
          </ArrowLink>
        </div>
      </div>
    </Section>
  );
}
