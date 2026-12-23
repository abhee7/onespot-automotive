import Link from "next/link";
import { Bike } from "lucide-react";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";

export function BikeEmpty({ bikeLabel, whatsappNumber }: { bikeLabel: string; whatsappNumber: string | null }) {
  return (
    <div className="mx-auto max-w-3xl rounded-panel border border-line bg-ink-2 px-6 py-14 text-center sm:px-14 sm:py-20">
      <Bike className="mx-auto size-10 text-brand" strokeWidth={1.25} aria-hidden="true" />
      <h2 className="type-h3 mt-5 text-balance">No accessories listed for your bike yet</h2>
      <p className="type-body mx-auto mt-3 max-w-md text-text-muted">
        We have nothing listed for the {bikeLabel} right now. Tell us what you are looking for and we will check what is available.
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <WhatsAppButton
          whatsappNumber={whatsappNumber}
          message={`Hi Onespot, I'm looking for accessories for my ${bikeLabel}`}
          label="Ask on WhatsApp"
          variant="brand"
          size="lg"
        />
        <Button asChild variant="surface" size="lg">
          <Link href="/shop">Browse all products</Link>
        </Button>
      </div>
    </div>
  );
}
