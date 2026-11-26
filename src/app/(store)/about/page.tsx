import type { Metadata } from "next";
import Link from "next/link";
import { Gauge, Handshake, MessageSquareText, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/shared/demo-badge";
import { PageHeader } from "@/components/shared/page-header";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { getStoreSettings } from "@/lib/settings";
import { generalEnquiryMessage } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "About",
  description: "About Onespot Automotive: a motorcycle accessories and modification workshop in Pune, Maharashtra.",
};

const VALUES = [
  { icon: Gauge, title: "Quality", body: "We favour parts and workmanship that hold up on real roads, not just on a shelf." },
  { icon: Ruler, title: "Precision", body: "Correct fitment, clean routing and careful finishing on every job." },
  { icon: Handshake, title: "Rider-first", body: "Recommendations start with how you ride, not with what we want to sell." },
  { icon: MessageSquareText, title: "Honest advice", body: "If a part is not right for your bike, we will tell you." },
];

const WHAT = [
  { title: "Accessories", body: "Helmets, riding gear, protection, luggage, lighting and more, ready to order online." },
  { title: "Installation", body: "Accessories fitted in the workshop, so you get the result without the guesswork." },
  { title: "Custom builds", body: "Planned, quoted and delivered builds, from protection packages to touring setups." },
];

export default async function AboutPage() {
  const settings = await getStoreSettings();
  return (
    <>
      <PageHeader
        eyebrow="About Onespot"
        title="Built for riders"
        description={`A motorcycle accessories and modification workshop in ${settings.city}, ${settings.state}.`}
        image="https://images.unsplash.com/photo-1552306062-29a5560e1c31"
        breadcrumbs={[{ label: "About" }]}
      />

      <section aria-label="Our story" className="py-20 sm:py-28">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
          <Reveal>
            <p className="eyebrow mb-4">Our story</p>
            <h2 className="display text-4xl sm:text-5xl">
              Made for the road<span className="text-brand">.</span>
            </h2>
          </Reveal>
          <Reveal delay={0.05} className="space-y-8">
            <div className="space-y-5 text-base leading-relaxed text-text-muted">
              <p>
                Onespot Automotive is a Pune workshop focused on motorcycle accessories and modifications. We help riders protect,
                equip and personalise their bikes, with advice that starts from how they actually ride.
              </p>
              <p>
                From a first set of crash guards to a full touring setup, the goal is the same: the right parts, fitted properly, with
                clear communication from the first message to the day you collect your bike.
              </p>
            </div>
            <div className="rounded-md border border-dashed border-line bg-surface p-6 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-heading text-sm font-semibold uppercase tracking-[0.18em]">The Onespot story</h3>
                <DemoBadge label="Demo" />
              </div>
              <p className="mt-4 text-sm leading-relaxed text-text-muted">
                Our story — to be written with the Onespot team. Founding story, workshop team and milestones will appear here once
                they are confirmed.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section aria-label="Our values" className="border-t border-line bg-surface/40 py-20 sm:py-28">
        <div className="container-x">
          <Reveal>
            <SectionHeading eyebrow="Values" title="How we work" />
          </Reveal>
          <ul className="mt-12 grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((v, i) => (
              <li key={v.title} className="bg-ink">
                <Reveal delay={i * 0.05} className="h-full">
                  <div className="flex h-full flex-col gap-4 p-7 sm:p-8">
                    <v.icon className="size-6 text-brand" strokeWidth={1.5} aria-hidden="true" />
                    <h3 className="font-heading text-xl font-bold uppercase tracking-tight">{v.title}</h3>
                    <p className="text-sm leading-relaxed text-text-muted">{v.body}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="What we do" className="border-t border-line py-20 sm:py-28">
        <div className="container-x">
          <Reveal>
            <SectionHeading
              eyebrow="What we do"
              title="Three things, done well"
              action={{ href: "/modifications", label: "Modification services" }}
            />
          </Reveal>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {WHAT.map((w, i) => (
              <li key={w.title}>
                <Reveal delay={i * 0.06}>
                  <p className="font-heading text-5xl font-bold tabular-nums text-line">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mt-4 border-t border-brand pt-4 font-heading text-lg font-bold uppercase tracking-tight">{w.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">{w.body}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-label="Visit us" className="border-t border-line py-20 sm:py-28">
        <div className="container-x flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow mb-5">Visit or message</p>
            <h2 className="display text-5xl sm:text-7xl">
              Say hello<span className="text-brand">.</span>
            </h2>
            <p className="mt-6 max-w-lg text-base text-text-muted">
              {settings.addressLine
                ? `${settings.addressLine}, ${settings.city}.`
                : "Workshop address to be confirmed. Message us and we will share the details."}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <WhatsAppButton
              whatsappNumber={settings.whatsappNumber}
              message={generalEnquiryMessage()}
              label="Chat on WhatsApp"
              variant="brand"
              size="xl"
            />
            <Button asChild variant="outline-light" size="xl">
              <Link href="/contact">Contact us</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
