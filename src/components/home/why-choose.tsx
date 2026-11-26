import { Headphones, ShieldCheck, Users, Wrench } from "lucide-react";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";

const PILLARS = [
  { icon: ShieldCheck, title: "Quality accessories", text: "Carefully selected gear and parts, chosen for fit, finish and durability on real roads." },
  { icon: Wrench, title: "Professional installation", text: "Fitment and installation available on request, handled with a mechanic's attention to detail." },
  { icon: Users, title: "Rider-focused recommendations", text: "Advice shaped around your bike, your riding style and your budget — not a catalogue push." },
  { icon: Headphones, title: "Customer assistance", text: "Questions before or after you buy? Reach us on WhatsApp or through the contact page." },
];

export function WhyChoose() {
  return (
    <section aria-label="Why choose Onespot" className="border-t border-line py-20 sm:py-28">
      <div className="container-x grid gap-14 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <Reveal>
          <SectionHeading eyebrow="Why Onespot" title="Ride better. Build smarter." description="One place for the gear, the parts and the people who know how to fit them." />
        </Reveal>
        <ol className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2">
          {PILLARS.map((p, i) => (
            <li key={p.title} className="bg-ink">
              <Reveal delay={i * 0.06} className="group h-full p-7 transition-colors hover:bg-surface sm:p-9">
                <div className="flex items-start justify-between">
                  <p.icon className="size-7 text-brand" strokeWidth={1.5} aria-hidden="true" />
                  <span className="font-heading text-sm font-medium tracking-widest text-text-muted">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <h3 className="mt-10 font-heading text-xl font-bold uppercase leading-tight tracking-tight">{p.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-text-muted">{p.text}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
