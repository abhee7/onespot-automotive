import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Gauge, Lightbulb, Palette, Shield } from "lucide-react";
import { BuildCard } from "@/components/modifications/build-card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { getStoreSettings } from "@/lib/settings";
import { generalEnquiryMessage } from "@/lib/whatsapp";
import { getModifications } from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Motorcycle modifications & custom builds",
  description:
    "Installation and custom builds in Pune: protection packages, touring setups, exhaust and performance, lighting and electronics, and styling.",
};

const SERVICES = [
  {
    icon: Shield,
    title: "Protection packages",
    body: "Crash guards, sliders, skid plates and tank protection chosen and fitted to suit your bike and how you ride it.",
  },
  {
    icon: Compass,
    title: "Touring setups",
    body: "Luggage racks, panniers, windscreens and comfort upgrades planned for long days and loaded bikes.",
  },
  {
    icon: Gauge,
    title: "Exhaust & performance",
    body: "Slip-ons and performance parts fitted with care, with honest advice on what each change does and does not do.",
  },
  {
    icon: Lightbulb,
    title: "Lighting & electronics",
    body: "Auxiliary lights, USB charging and accessories wired neatly and safely, without compromising the stock loom.",
  },
  {
    icon: Palette,
    title: "Styling",
    body: "Seats, mirrors, levers and finishing details that make the bike unmistakably yours.",
  },
];

const STEPS = [
  { n: "01", title: "Consult", body: "Tell us about your bike, how you ride and what you want to change. We listen first." },
  { n: "02", title: "Plan", body: "We recommend parts, confirm fitment and share a quote and timeline before any work starts." },
  { n: "03", title: "Install", body: "Fitted in the workshop with the right tools and a careful, tidy finish." },
  { n: "04", title: "Ride", body: "A final check and handover, so you collect the bike ready for the road." },
];

export default async function ModificationsPage() {
  const [mods, settings] = await Promise.all([getModifications(), getStoreSettings()]);
  return (
    <>
      <PageHeader
        eyebrow="Installation & custom builds"
        title="Modifications"
        description="From a single installed accessory to a full custom build, we plan it with you and fit it properly."
        breadcrumbs={[{ label: "Modifications" }]}
      >
        <div className="flex flex-wrap gap-3">
          <WhatsAppButton
            whatsappNumber={settings.whatsappNumber}
            message={generalEnquiryMessage("a modification or custom build")}
            label="Plan a build on WhatsApp"
            variant="brand"
            size="xl"
          />
          <Button asChild variant="outline-light" size="xl">
            <Link href="/contact">Contact us</Link>
          </Button>
        </div>
      </PageHeader>

      <section aria-label="What we do" className="py-20 sm:py-28">
        <div className="container-x">
          <Reveal>
            <SectionHeading
              eyebrow="What we do"
              title="Services"
              description="Every job is quoted individually after we understand your bike and your plan."
            />
          </Reveal>
          <ul className="mt-12 grid gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((s, i) => (
              <li key={s.title} className="bg-ink">
                <Reveal delay={(i % 3) * 0.05} className="h-full">
                  <div className="flex h-full flex-col gap-4 p-7 sm:p-9">
                    <s.icon className="size-6 text-brand" strokeWidth={1.5} aria-hidden="true" />
                    <h3 className="font-heading text-xl font-bold uppercase tracking-tight">{s.title}</h3>
                    <p className="flex-1 text-sm leading-relaxed text-text-muted">{s.body}</p>
                    <p className="border-t border-line pt-4 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted">
                      Quote on enquiry
                    </p>
                  </div>
                </Reveal>
              </li>
            ))}
            <li className="flex flex-col justify-between gap-6 bg-surface p-7 sm:p-9">
              <div>
                <h3 className="font-heading text-xl font-bold uppercase tracking-tight">Something else?</h3>
                <p className="mt-3 text-sm leading-relaxed text-text-muted">
                  Have a different idea? Describe it and we will tell you honestly whether and how we can do it.
                </p>
              </div>
              <Link
                href="/contact"
                className="font-heading text-xs font-semibold uppercase tracking-[0.18em] text-brand underline-offset-4 hover:underline"
              >
                Start a conversation
              </Link>
            </li>
          </ul>
        </div>
      </section>

      <section aria-label="Our process" className="border-t border-line bg-surface/40 py-20 sm:py-28">
        <div className="container-x">
          <Reveal>
            <SectionHeading eyebrow="Process" title="How it works" />
          </Reveal>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.n}>
                <Reveal delay={i * 0.06}>
                  <p className="font-heading text-5xl font-bold text-line tabular-nums">{s.n}</p>
                  <h3 className="mt-4 border-t border-brand pt-4 font-heading text-lg font-bold uppercase tracking-tight">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">{s.body}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-label="Builds" className="border-t border-line py-20 sm:py-28">
        <div className="container-x">
          <Reveal>
            <SectionHeading
              eyebrow="Showcase"
              title="Sample builds"
              description="Sample builds shown for presentation. Real project galleries will replace them."
              action={{ href: "/our-work", label: "See our work" }}
            />
          </Reveal>
          {mods.length === 0 ? (
            <p className="mt-12 rounded-md border border-dashed border-line p-10 text-center text-sm text-text-muted">
              Builds will appear here soon.
            </p>
          ) : (
            <ul className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {mods.map((m) => (
                <li key={m.id}>
                  <BuildCard mod={m} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-label="Plan your build" className="border-t border-line py-20 sm:py-28">
        <div className="container-x flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow mb-5">Let&apos;s talk</p>
            <h2 className="display text-5xl sm:text-7xl">
              Ready to start<span className="text-brand">?</span>
            </h2>
            <p className="mt-6 max-w-lg text-base text-text-muted">
              Share your bike and your plan. We will help you choose the right parts and give you a clear quote.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <WhatsAppButton
              whatsappNumber={settings.whatsappNumber}
              message={generalEnquiryMessage("a modification or custom build")}
              label="Chat on WhatsApp"
              variant="brand"
              size="xl"
            />
            <Button asChild variant="outline-light" size="xl">
              <Link href="/contact">Send an enquiry</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
