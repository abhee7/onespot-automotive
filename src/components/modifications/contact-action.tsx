import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ArrowLink } from "@/components/shared/arrow-link";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { resolveWhatsAppNumber } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

type ContactActionProps = {
  /** settings.whatsappNumber */
  whatsappNumber: string | null;
  /** First WhatsApp message, already written for the visitor. */
  message: string;
  className?: string;
};

/**
 * The one contact action of a page. With a WhatsApp number it is the WhatsApp button and a quiet link to the enquiry
 * form; without one it is a single button to the form, not two buttons to the same page.
 */
export function ContactAction({ whatsappNumber, message, className }: ContactActionProps) {
  if (!resolveWhatsAppNumber(whatsappNumber)) {
    return (
      <Button asChild variant="brand" size="xl" className={className}>
        <Link href="/contact">
          Send an enquiry <ArrowRight data-icon="inline-end" />
        </Link>
      </Button>
    );
  }
  return (
    <div className={cn("flex flex-wrap items-center gap-x-7 gap-y-3", className)}>
      <WhatsAppButton whatsappNumber={whatsappNumber} message={message} label="Chat on WhatsApp" variant="brand" size="xl" />
      <ArrowLink href="/contact">Or send an enquiry</ArrowLink>
    </div>
  );
}
