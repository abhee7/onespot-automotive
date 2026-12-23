import { BadgeCheck, Bike, Headphones, Wrench } from "lucide-react";
import { ArrowLink } from "@/components/shared/arrow-link";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";

// statements of how the shop works: no warranty, delivery-time or rating claims
const REASONS = [
  { icon: BadgeCheck, title: "Genuine products", text: "Parts and gear from the brands named on every listing, with the price shown up front." },
  { icon: Wrench, title: "Fitment assistance", text: "Tell us your bike, model and year. We check fitment with you before you pay." },
  { icon: Bike, title: "Rider-focused expertise", text: "Advice shaped by how and where you ride, from daily commutes to long tours." },
  { icon: Headphones, title: "Customer support", text: "Reach us before or after you buy, and report a problem with an order online." },
];

export function WhyChoose() {
  return (
    <Section tone="ink-2" aria-labelledby="why-title" containerClassName="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <Reveal>
        <SectionHeading
          id="why-title"
          eyebrow="Why Onespot"
          title="Good advice, then good parts"
          description="One place for the gear, the parts and the workshop that can fit them."
        />
        <ArrowLink href="/about" className="mt-5">
          About Onespot
        </ArrowLink>
      </Reveal>
      <ul className="grid gap-x-12 sm:grid-cols-2">
        {REASONS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="border-t border-line py-7 sm:py-9">
            <Reveal delay={(i % 2) * 0.06} className="flex gap-5 sm:block">
              <Icon className="size-7 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
              <div className="sm:mt-6">
                <h3 className="type-h3">{title}</h3>
                <p className="type-body mt-2 text-text-muted">{text}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}
