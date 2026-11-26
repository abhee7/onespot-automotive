import Link from "next/link";
import { Button } from "@/components/ui/button";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";

export function BikeEmpty({ bikeLabel, whatsappNumber }: { bikeLabel: string; whatsappNumber: string | null }) {
  return (
    <div className="mx-auto max-w-2xl rounded-md border border-dashed border-line px-6 py-16 text-center sm:px-12">
      <h2 className="display text-3xl sm:text-4xl">No accessories found for your bike yet</h2>
      <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-text-muted">
        We have nothing listed for the {bikeLabel} right now. Tell us what you are looking for and Onespot can source compatible parts for you.
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <WhatsAppButton
          whatsappNumber={whatsappNumber}
          message={`Hi Onespot, I'm looking for accessories for my ${bikeLabel}`}
          label="Ask on WhatsApp"
          variant="brand"
          size="lg"
        />
        <Button asChild variant="outline-light" size="lg">
          <Link href="/contact">Contact us</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="rounded-md border-line">
          <Link href="/shop">Browse all products</Link>
        </Button>
      </div>
    </div>
  );
}
