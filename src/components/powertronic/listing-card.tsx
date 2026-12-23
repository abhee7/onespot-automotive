import Link from "next/link";
import { ArrowRight, Wrench } from "lucide-react";
import { EnquireLink } from "@/components/ecu/enquire-link";
import { ListingRow } from "@/components/ecu/listing-row";
import { Button } from "@/components/ui/button";
import { generationLabel } from "@/lib/powertronic/constants";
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
  const message = listingWhatsAppMessage({
    listingName: r.listing.name,
    maker,
    model,
    yearLabel: r.yearLabel,
    yearsSpecified: r.yearsSpecified,
    year,
    generation: r.generation ? generationLabel(r.generation) : null,
  });
  const bike = bikeLabel({ maker, model, yearLabel: r.yearLabel, yearsSpecified: r.yearsSpecified, year });

  return (
    <ListingRow
      image={r.listing.image}
      name={r.listing.name}
      href={r.listing.href}
      badges={
        <>
          <GenerationBadge generation={r.generation} />
          <StatusBadge view={r.view} />
        </>
      }
      facts={[
        { label: "Model", value: model },
        { label: "Model years", value: r.yearsSpecified ? r.yearLabel : "Not specified" },
      ]}
      price={r.listing.price}
      mrp={r.mrp}
    >
      {r.listing.href ? (
        <Button asChild variant="surface" size="lg" className="w-full">
          <Link href={r.listing.href}>
            View product <ArrowRight data-icon="inline-end" />
            <span className="sr-only">: {r.listing.name}</span>
          </Link>
        </Button>
      ) : (
        <>
          <EnquireLink message={message} label="Enquire" about={r.listing.name} whatsappNumber={whatsappNumber} variant="surface" className="w-full" />
          <Button asChild variant="ghost" size="lg" className="w-full">
            <Link href={installationEnquiryHref(bike)}>
              <Wrench data-icon="inline-start" />
              Installation
              <span className="sr-only"> enquiry for {r.listing.name}</span>
            </Link>
          </Button>
        </>
      )}
    </ListingRow>
  );
}
