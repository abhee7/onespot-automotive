import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { MapMesh, TechGrid } from "./tech-art";

/** Feature block on /brands/race-dynamics linking to the PowerTRONIC page. */
export function PowertronicBrandBlock() {
  return (
    <section aria-labelledby="pt-brand-block-title" className="relative isolate overflow-hidden border-b border-line bg-ink">
      <TechGrid />
      <div className="container-x grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <div>
          <p className="eyebrow mb-5">Performance electronics</p>
          <h2 id="pt-brand-block-title" className="display text-[clamp(2.25rem,5vw,4.5rem)]">
            PowerTRONIC <span className="text-brand">ECU</span>
          </h2>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-text-muted sm:text-lg">
            Race Dynamics&apos; piggyback ECU, listed motorcycle by motorcycle. Find the listing for your bike, then talk to us about
            installation.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="xl">
              <Link href={POWERTRONIC.listPath}>
                Shop PowerTRONIC by motorcycle <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild variant="outline-light" size="xl">
              <Link href={`${POWERTRONIC.pagePath}#selector`}>Check compatibility</Link>
            </Button>
          </div>
        </div>
        <MapMesh className="mx-auto hidden max-w-md lg:block" />
      </div>
    </section>
  );
}
