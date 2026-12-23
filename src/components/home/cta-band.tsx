import Link from "next/link";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { generalEnquiryMessage, resolveWhatsAppNumber } from "@/lib/whatsapp";

export function CtaBand({ whatsappNumber }: { whatsappNumber: string | null }) {
  const whatsapp = resolveWhatsAppNumber(whatsappNumber);
  return (
    <Section divided aria-labelledby="cta-title">
      <Reveal className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <h2 id="cta-title" className="display type-h1">
            Planning a build?
          </h2>
          <p className="type-lead mt-5 max-w-xl text-text-muted">
            Tell us about your bike and what you have in mind. We will help you choose the right parts.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          {/* without a business number the button itself is the contact link, so a second one would repeat it */}
          <WhatsAppButton whatsappNumber={whatsappNumber} message={generalEnquiryMessage("planning a build")} label="Chat on WhatsApp" variant="brand" size="xl" />
          <Button asChild variant="outline-light" size="xl">
            {whatsapp ? <Link href="/contact">Contact us</Link> : <Link href="/modifications">See modifications</Link>}
          </Button>
        </div>
      </Reveal>
    </Section>
  );
}
