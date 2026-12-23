import { RevealGroup, RevealItem } from "@/components/motion/reveal-group";
import { ContactAction } from "@/components/modifications/contact-action";
import { Section } from "@/components/shared/section";
import { generalEnquiryMessage } from "@/lib/whatsapp";

type BuildCtaProps = {
  title: string;
  text: string;
  whatsappNumber: string | null;
  /** What the WhatsApp message says the visitor wants to know more about. */
  topic: string;
  tone?: "ink" | "ink-2";
};

/** Closing band of the build pages: one title, one contact action. */
export function BuildCta({ title, text, whatsappNumber, topic, tone = "ink" }: BuildCtaProps) {
  return (
    <Section aria-labelledby="build-cta-title" tone={tone} divided>
      <RevealGroup className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-20">
        <RevealItem>
          <h2 id="build-cta-title" className="display type-h1">
            {title}
          </h2>
        </RevealItem>
        <RevealItem index={1}>
          <p className="type-lead max-w-md text-text-muted">{text}</p>
          <ContactAction whatsappNumber={whatsappNumber} message={generalEnquiryMessage(topic)} className="mt-8" />
        </RevealItem>
      </RevealGroup>
    </Section>
  );
}
