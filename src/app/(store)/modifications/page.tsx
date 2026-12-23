import type { Metadata } from "next";
import { BuildCta } from "@/components/modifications/build-cta";
import { BuildGrid } from "@/components/modifications/build-grid";
import { ContactAction } from "@/components/modifications/contact-action";
import { ImageReveal } from "@/components/motion/image-reveal";
import { RevealGroup, RevealItem } from "@/components/motion/reveal-group";
import { ArrowLink } from "@/components/shared/arrow-link";
import { MediaFrame } from "@/components/shared/media-frame";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { getStoreSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { generalEnquiryMessage } from "@/lib/whatsapp";
import { getCategories, getModifications } from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Motorcycle modifications & custom builds",
  description:
    "Installation and custom builds in Pune: protection packages, touring setups, exhaust and performance, lighting and electronics, and styling.",
};

/** Stock photos from docs/image-pool.md. The first shows a workshop that is not ours, so the header says so. */
const HEADER_PHOTO = "https://images.unsplash.com/photo-1636761358757-0a616eb9e17e";
const SERVICES_PHOTO = "https://images.unsplash.com/photo-1795189680389-c8cb90155fe2";

/** `category` links the service to the parts we sell for it, while that category exists. */
const SERVICES = [
  {
    title: "Protection packages",
    body: "Crash guards, sliders, skid plates and tank protection chosen and fitted to suit your bike and how you ride it.",
    category: "crash-guards-protection",
  },
  {
    title: "Touring setups",
    body: "Luggage racks, panniers, windscreens and comfort upgrades planned for long days and loaded bikes.",
    category: "touring-accessories",
  },
  {
    title: "Exhaust & performance",
    body: "Slip-ons and performance parts fitted with care, with honest advice on what each change does and does not do.",
    category: "exhaust-systems",
  },
  {
    title: "Lighting & electronics",
    body: "Auxiliary lights, USB charging and accessories wired neatly and safely, without compromising the stock loom.",
    category: "lighting",
  },
  {
    title: "Styling",
    body: "Seats, mirrors, levers and finishing details that make the bike unmistakably yours.",
    category: "bike-styling",
  },
  {
    title: "Something else?",
    body: "Have a different idea? Describe it and we will tell you honestly whether and how we can do it.",
    category: null,
  },
];

const STEPS = [
  { title: "Consult", body: "Tell us about your bike, how you ride and what you want to change. We listen first." },
  { title: "Plan", body: "We recommend parts, confirm fitment and share a quote and timeline before any work starts." },
  { title: "Install", body: "Fitted in the workshop with the right tools and a careful, tidy finish." },
  { title: "Ride", body: "A final check and handover, so you collect the bike ready for the road." },
];

export default async function ModificationsPage() {
  const [mods, settings, categories] = await Promise.all([getModifications(), getStoreSettings(), getCategories()]);
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));
  const hasBuilds = mods.length > 0;

  return (
    <>
      <PageHeader
        eyebrow="Installation & custom builds"
        title="Modifications"
        description="From a single installed accessory to a full custom build, we plan it with you and fit it properly."
        breadcrumbs={[{ label: "Modifications" }]}
        // our own builds lead the page as soon as there are some
        image={hasBuilds ? null : HEADER_PHOTO}
        imageAlt="A mechanic working on a motorcycle inside a garage"
      >
        <ContactAction
          whatsappNumber={settings.whatsappNumber}
          message={generalEnquiryMessage("a modification or custom build")}
        />
        {!hasBuilds && <p className="type-label mt-6 text-white/75">Illustrative photo</p>}
      </PageHeader>

      {hasBuilds && (
        <Section aria-labelledby="builds-title">
          <SectionHeading id="builds-title" title="Our builds" action={{ href: "/our-work", label: "See all photos" }} />
          <BuildGrid mods={mods} className="mt-10 sm:mt-14" />
        </Section>
      )}

      <Section aria-labelledby="services-title" tone={hasBuilds ? "ink-2" : "ink"}>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              id="services-title"
              title="What we do"
              description="Every job is quoted individually after we understand your bike and your plan."
            />
            <ImageReveal className="mt-10 hidden aspect-[4/3] rounded-card lg:block">
              <MediaFrame src={SERVICES_PHOTO} alt="" ratio="fill" sizes="(min-width: 1024px) 40vw, 1px" />
            </ImageReveal>
          </div>
          <ul className="border-t border-line">
            {SERVICES.map((s) => {
              const category = s.category ? categoryBySlug.get(s.category) : undefined;
              return (
                <li key={s.title} className="border-b border-line py-7 sm:py-9">
                  <h3 className="type-h3">{s.title}</h3>
                  <p className="type-body mt-2 max-w-xl text-text-muted">{s.body}</p>
                  {category && (
                    <ArrowLink href={`/categories/${category.slug}`} className="mt-2">
                      Shop {category.name.toLowerCase()}
                    </ArrowLink>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </Section>

      <Section aria-labelledby="process-title" tone={hasBuilds ? "ink" : "ink-2"}>
        <SectionHeading id="process-title" title="How it works" />
        <RevealGroup as="ol" className="mt-10 grid sm:mt-14 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <RevealItem
              key={s.title}
              as="li"
              index={i}
              className={cn(
                // a line down the side on phones, across the top on desktop
                "relative border-l border-line-strong pb-10 pl-7 last:pb-0 lg:border-l-0 lg:border-t lg:pb-0 lg:pl-0 lg:pr-10 lg:pt-8",
              )}
            >
              <span
                aria-hidden="true"
                className="absolute -left-[5px] top-1.5 size-[9px] -skew-x-[20deg] bg-brand lg:-top-[5px] lg:left-0"
              />
              <h3 className="type-h3">
                <span className="mr-2 tabular-nums text-text-muted">{i + 1}.</span>
                {s.title}
              </h3>
              <p className="type-body mt-2 max-w-md text-text-muted">{s.body}</p>
            </RevealItem>
          ))}
        </RevealGroup>
        {!hasBuilds && (
          <p className="type-small mt-12 max-w-xl border-t border-line pt-6 text-text-muted">
            Photos of completed builds are not on the site yet. We are putting our portfolio together, and only our own
            work will appear in it.
          </p>
        )}
      </Section>

      <BuildCta
        title="Ready to start?"
        text="Share your bike and your plan. We will help you choose the right parts and give you a clear quote."
        whatsappNumber={settings.whatsappNumber}
        topic="a modification or custom build"
        tone={hasBuilds ? "ink-2" : "ink"}
      />
    </>
  );
}
