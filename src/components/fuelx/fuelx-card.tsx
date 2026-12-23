import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EnquireLink } from "@/components/ecu/enquire-link";
import { ListingRow } from "@/components/ecu/listing-row";
import { ECU_BADGE } from "@/components/powertronic/status-badge";
import { Button } from "@/components/ui/button";
import { LINES } from "@/lib/ecu/families";
import { cn } from "@/lib/utils";
import type { FuelxCard as Card } from "@/services/fuelx";
import { entryMessage } from "./message";
import { StateBadge } from "./state-badge";

/** One motorcycle-specific FuelX listing. Links to the product page only when the listing is public. */
export function FuelxCard({ entry: e, year, whatsappNumber }: { entry: Card; year: number | null; whatsappNumber: string | null }) {
  return (
    <ListingRow
      image={e.image}
      name={e.listing.name}
      href={e.listing.href}
      badges={
        <>
          <span className={cn(ECU_BADGE, "border-brand/50 bg-brand/10 text-brand")}>{LINES[e.line].name}</span>
          <StateBadge state={e.state} />
        </>
      }
      facts={[
        { label: "Model years", value: e.yearLabel },
        ...(e.configuration ? [{ label: "Motorcycle configuration", value: e.configuration }] : []),
      ]}
      price={e.listing.price}
    >
      {e.listing.href ? (
        <Button asChild variant="surface" size="lg" className="w-full">
          <Link href={e.listing.href}>
            View product <ArrowRight data-icon="inline-end" />
            <span className="sr-only">: {e.listing.name}</span>
          </Link>
        </Button>
      ) : (
        <EnquireLink message={entryMessage(e, year)} label="Enquire" about={e.listing.name} whatsappNumber={whatsappNumber} variant="surface" className="w-full" />
      )}
    </ListingRow>
  );
}
