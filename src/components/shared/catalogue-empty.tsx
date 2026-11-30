import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { cn } from "@/lib/utils";

/** Shown when the public catalogue (or a category / brand / bike listing) has no published products. */
export function CatalogueEmpty({
  whatsappNumber,
  message = "Hi Onespot, what accessories do you have available right now?",
  className,
}: {
  whatsappNumber: string | null;
  message?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto max-w-2xl rounded-md border border-dashed border-line px-6 py-16 text-center sm:px-12",
        className,
      )}
    >
      <PackageSearch className="mx-auto size-9 text-brand" strokeWidth={1.25} aria-hidden="true" />
      <h2 className="display mt-6 text-3xl sm:text-4xl">Products are being updated. Check back soon.</h2>
      <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-text-muted">
        We are adding verified parts and accessories to the online catalogue. Message us on WhatsApp for availability,
        prices and fitment for your bike.
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <WhatsAppButton
          whatsappNumber={whatsappNumber}
          message={message}
          label="Ask on WhatsApp"
          variant="brand"
          size="lg"
        />
        <Button asChild variant="outline-light" size="lg">
          <Link href="/shop-by-bike">Shop by bike</Link>
        </Button>
      </div>
    </div>
  );
}
