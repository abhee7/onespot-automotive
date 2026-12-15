import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LINES } from "@/lib/ecu/families";
import { formatINR, imageUrl } from "@/lib/format";
import { PRICE_ON_REQUEST } from "@/lib/powertronic/constants";
import { buildWhatsAppUrl, resolveWhatsAppNumber } from "@/lib/whatsapp";
import type { FuelxCard as Card } from "@/services/fuelx";
import { entryMessage } from "./message";
import { StateBadge } from "./state-badge";

const dt = "font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted";

/** One motorcycle-specific FuelX listing. Links to the product page only when the listing is public. */
export function FuelxCard({ entry: e, year, whatsappNumber }: { entry: Card; year: number | null; whatsappNumber: string | null }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-md border border-line bg-surface p-5 transition-colors hover:border-white/30">
      {e.image && (
        <div className="relative -mx-5 -mt-5 mb-5 aspect-[4/3] border-b border-line bg-surface">
          <Image
            src={imageUrl(e.image.url, 800)}
            alt={e.image.alt}
            fill
            loading="lazy"
            sizes="(min-width: 1440px) 440px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 100vw"
            className="object-contain p-4"
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-sm border border-brand/50 bg-brand/10 px-2 py-1 font-heading text-[10px] font-semibold uppercase tracking-[0.14em] text-brand">
          {LINES[e.line].name}
        </span>
        <StateBadge state={e.state} />
      </div>
      <h3 className="mt-4 font-heading text-base font-bold leading-snug tracking-tight sm:text-lg">
        {e.listing.href ? (
          <Link href={e.listing.href} className="transition-colors hover:text-brand">
            {e.listing.name}
          </Link>
        ) : (
          e.listing.name
        )}
      </h3>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className={dt}>Model years</dt>
          <dd className="mt-1 tabular-nums">{e.yearLabel}</dd>
        </div>
        <div>
          <dt className={dt}>Onespot price</dt>
          <dd className="mt-1 font-heading font-semibold tabular-nums">{e.listing.price ? formatINR(e.listing.price) : PRICE_ON_REQUEST}</dd>
        </div>
        {e.configuration && (
          <div className="col-span-2">
            <dt className={dt}>Motorcycle configuration</dt>
            <dd className="mt-1">{e.configuration}</dd>
          </div>
        )}
      </dl>
      <div className="mt-auto pt-5">
        {e.listing.href ? (
          <Button asChild variant="brand" size="lg" className="w-full">
            <Link href={e.listing.href}>
              View product <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="brand" size="lg" className="w-full">
            <a href={buildWhatsAppUrl(entryMessage(e, year), resolveWhatsAppNumber(whatsappNumber))} target="_blank" rel="noopener noreferrer">
              <MessageCircle data-icon="inline-start" />
              Enquire
              <span className="sr-only"> about {e.listing.name} on WhatsApp (opens in a new tab)</span>
            </a>
          </Button>
        )}
      </div>
    </article>
  );
}