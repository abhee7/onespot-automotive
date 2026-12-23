import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MediaFrame } from "@/components/shared/media-frame";
import { Button } from "@/components/ui/button";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { getPowertronicImages } from "@/services/powertronic";

/** Feature block on /brands/race-dynamics linking to the PowerTRONIC page. */
export async function PowertronicBrandBlock() {
  const image = (await getPowertronicImages())[POWERTRONIC.productSku]?.[0];
  return (
    <section aria-labelledby="pt-brand-block-title" className="section-y-sm border-b border-line bg-ink">
      <div className={cn("container-x grid items-center gap-x-16 gap-y-10", image && "lg:grid-cols-2")}>
        <div>
          <p className="eyebrow mb-4">Performance electronics</p>
          <h2 id="pt-brand-block-title" className="display type-h2">
            PowerTRONIC ECU
          </h2>
          <p className="type-body mt-5 max-w-xl text-text-muted">
            Race Dynamics&apos; piggyback ECU, listed motorcycle by motorcycle. Find the listing for your bike, then talk to us about
            installation.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="lg">
              <Link href={POWERTRONIC.listPath}>
                Shop PowerTRONIC by motorcycle <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild variant="outline-light" size="lg">
              <Link href={`${POWERTRONIC.pagePath}#selector`}>Check compatibility</Link>
            </Button>
          </div>
        </div>
        {image && (
          <MediaFrame
            src={image.url}
            alt={image.alt || `${POWERTRONIC.brandName} ${POWERTRONIC.productName}`}
            ratio="16/9"
            fit="plinth"
            sizes="(min-width: 1440px) 660px, (min-width: 1024px) 47vw, 100vw"
            maxWidth={1400}
            className="rounded-panel"
            imageClassName="p-6 sm:p-10"
          />
        )}
      </div>
    </section>
  );
}
