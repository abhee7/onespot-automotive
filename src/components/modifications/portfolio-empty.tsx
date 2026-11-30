import Link from "next/link";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { generalEnquiryMessage } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

/** Honest empty state for the build portfolio: no placeholder builds, just a way to start a conversation. */
export function PortfolioEmpty({ whatsappNumber, className }: { whatsappNumber: string | null; className?: string }) {
  return (
    <div
      className={cn(
        "mx-auto max-w-2xl rounded-md border border-dashed border-line px-6 py-14 text-center sm:px-12",
        className,
      )}
    >
      <Wrench className="mx-auto size-8 text-brand" strokeWidth={1.25} aria-hidden="true" />
      <h2 className="display mt-6 text-3xl sm:text-4xl">Our build portfolio is being updated</h2>
      <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-text-muted">
        We are putting together photos of completed work. Planning a modification or installation? Send us an enquiry
        and we will talk it through with you.
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <WhatsAppButton
          whatsappNumber={whatsappNumber}
          message={generalEnquiryMessage("a modification or custom build")}
          label="Enquire on WhatsApp"
          variant="brand"
          size="lg"
        />
        <Button asChild variant="outline-light" size="lg">
          <Link href="/contact">Send an enquiry</Link>
        </Button>
      </div>
    </div>
  );
}
