import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/shared/reveal";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { generalEnquiryMessage } from "@/lib/whatsapp";

export function CtaBand({ whatsappNumber }: { whatsappNumber: string | null }) {
  return (
    <section aria-label="Plan your build" className="border-t border-line">
      <div className="container-x py-20 sm:py-28">
        <Reveal className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow mb-5">Let&apos;s talk</p>
            <h2 className="display text-5xl sm:text-7xl lg:text-8xl">
              Planning
              <br />a build<span className="text-brand">?</span>
            </h2>
            <p className="mt-6 max-w-lg text-base text-text-muted">
              Tell us about your bike and what you have in mind. We&apos;ll help you choose the right parts.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <WhatsAppButton
              whatsappNumber={whatsappNumber}
              message={generalEnquiryMessage("planning a build")}
              label="Chat on WhatsApp"
              variant="brand"
              size="xl"
            />
            <Button asChild variant="outline-light" size="xl">
              <Link href="/contact">Contact us</Link>
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
