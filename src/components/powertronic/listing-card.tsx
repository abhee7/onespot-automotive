import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MessageCircle, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MRP_LABEL, PRICE_ON_REQUEST, generationLabel } from "@/lib/powertronic/constants";
import { formatINR, imageUrl } from "@/lib/format";
import { buildWhatsAppUrl, resolveWhatsAppNumber } from "@/lib/whatsapp";
import type { CustomerFitment } from "@/services/powertronic";
import { GenerationBadge } from "./generation-badge";
import { bikeLabel, installationEnquiryHref, listingWhatsAppMessage } from "./shared";
import { StatusBadge } from "./status-badge";

/**
 * One motorcycle-specific PowerTRONIC listing on the collection page. Links to the product page only when the
 * listing is public (published with an approved price); otherwise offers a pre-filled WhatsApp / installation enquiry.
 */
export function ListingCard({
  record: r,
  maker,
  model,
  year,
  whatsappNumber,
}: {
  record: CustomerFitment;
  maker: string;
  model: string;
  /** the model year the customer filtered by, if any */
  year: number | null;
  whatsappNumber: string | null;
}) {
  const wa = buildWhatsAppUrl(
    listingWhatsAppMessage({
      listingName: r.listing.name,
      maker,
      model,
      yearLabel: r.yearLabel,
      yearsSpecified: r.yearsSpecified,
      year,
      generation: r.generation ? generationLabel(r.generation) : null,
    }),
    resolveWhatsAppNumber(whatsappNumber),
  );
  const bike = bikeLabel({ maker, model, yearLabel: r.yearLabel, yearsSpecified: r.yearsSpecified, year });

  return (
    <article className="@container flex h-full flex-col overflow-hidden rounded-md border border-line bg-surface p-5 transition-colors hover:border-white/30">
      {/* Photo only when the gallery rule yields one; otherwise the card stays compact (no placeholder). */}
      {r.listing.image && (
        <div className="relative -mx-5 -mt-5 mb-5 aspect-[4/3] border-b border-line bg-surface">
          <Image
            src={imageUrl(r.listing.image.url, 800)}
            alt={r.listing.image.alt || r.listing.name}
            fill
            loading="lazy"
            sizes="(min-width: 1440px) 440px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 100vw"
            className="object-contain p-4"
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <GenerationBadge generation={r.generation} />
        <StatusBadge view={r.view} />
      </div>

      <p className="mt-4 truncate font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted" title={model}>
        <span className="sr-only">Model: </span>
        {model}
      </p>
      <h3 className="mt-1.5 font-heading text-base font-bold leading-snug tracking-tight sm:text-lg">
        {r.listing.href ? (
          <Link href={r.listing.href} className="transition-colors hover:text-brand">
            {r.listing.name}
          </Link>
        ) : (
          r.listing.name
        )}
      </h3>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">Model years</dt>
          <dd className="mt-1 tabular-nums">{r.yearsSpecified ? r.yearLabel : "Not specified"}</dd>
        </div>
        <div>
          <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">Onespot price</dt>
          <dd className="mt-1 font-heading font-semibold tabular-nums">{r.listing.price ? formatINR(r.listing.price) : PRICE_ON_REQUEST}</dd>
        </div>
        {r.mrp && (
          <div className="col-span-2">
            <dt className="text-xs text-text-muted">{MRP_LABEL}</dt>
            <dd className="text-xs tabular-nums text-white">{formatINR(r.mrp)}</dd>
          </div>
        )}
      </dl>

      <div className="mt-auto flex flex-col gap-2 pt-5 @[22rem]:flex-row">
        {r.listing.href ? (
          <Button asChild variant="brand" size="lg" className="w-full @[22rem]:flex-1">
            <Link href={r.listing.href}>
              View product <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        ) : (
          <>
            <Button asChild variant="brand" size="lg" className="w-full @[22rem]:flex-1">
              <a href={wa} target="_blank" rel="noopener noreferrer">
                <MessageCircle data-icon="inline-start" />
                Enquire
                <span className="sr-only"> about {r.listing.name} on WhatsApp (opens in a new tab)</span>
              </a>
            </Button>
            <Button asChild variant="outline-light" size="lg" className="w-full @[22rem]:flex-1">
              <Link href={installationEnquiryHref(bike)}>
                <Wrench data-icon="inline-start" />
                Installation
                <span className="sr-only"> enquiry for {r.listing.name}</span>
              </Link>
            </Button>
          </>
        )}
      </div>
    </article>
  );
}
