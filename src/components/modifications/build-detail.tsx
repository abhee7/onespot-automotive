import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, Search } from "lucide-react";
import { EnquiryForm } from "@/components/contact/enquiry-form";
import { PhotoGrid } from "@/components/modifications/photo-grid";
import { RevealGroup, RevealItem } from "@/components/motion/reveal-group";
import { DemoBadge } from "@/components/shared/demo-badge";
import { MediaFrame } from "@/components/shared/media-frame";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { generalEnquiryMessage, resolveWhatsAppNumber } from "@/lib/whatsapp";
import type { ModificationDTO } from "@/types";

type BuildDetailProps = {
  mod: ModificationDTO;
  prev: ModificationDTO | null;
  next: ModificationDTO | null;
  whatsappNumber: string | null;
};

function OtherBuild({ mod, direction }: { mod: ModificationDTO; direction: "Previous" | "Next" }) {
  const Icon = direction === "Previous" ? ArrowLeft : ArrowRight;
  return (
    <Link
      href={`/modifications/${mod.slug}`}
      className="group relative flex min-h-60 items-end overflow-hidden outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:min-h-80"
    >
      <MediaFrame src={mod.coverImage} alt="" ratio="fill" scrim="bottom" zoom sizes="(min-width: 768px) 50vw, 100vw" />
      <span className={cn("relative flex w-full items-end justify-between gap-6 p-6 sm:p-10", direction === "Previous" && "flex-row-reverse")}>
        <span className={cn("min-w-0 flex-1", direction === "Previous" && "text-right md:text-left")}>
          <span className="type-label block text-white/80">
            {direction} build{mod.isSample && " (sample)"}
          </span>
          <span className="type-h3 mt-1 block text-balance break-words">{mod.title}</span>
        </span>
        <Icon
          className={cn(
            "size-6 shrink-0 transition duration-300 ease-out-expo group-hover:text-brand",
            direction === "Previous" ? "group-hover:-translate-x-1" : "group-hover:translate-x-1",
          )}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}

/** Everything on a build's own page below the site header. */
export function BuildDetail({ mod, prev, next, whatsappNumber }: BuildDetailProps) {
  const bike = `${mod.bikeMake} ${mod.bikeModel}`;
  const paragraphs = mod.description.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const gallery = mod.images.length ? mod.images : [{ url: mod.coverImage, alt: mod.title }];
  const facts = [
    { label: "Bike", value: bike },
    { label: "Build type", value: mod.buildType },
    ...(mod.durationDays ? [{ label: "Duration", value: `${mod.durationDays} ${mod.durationDays === 1 ? "day" : "days"}` }] : []),
  ];
  // with two builds, "previous" and "next" are the same one
  const others = [prev?.slug !== next?.slug ? prev : null, next];

  return (
    <>
      <PageHeader
        eyebrow={mod.buildType}
        title={mod.title}
        description={mod.summary}
        image={mod.coverImage}
        imageAlt={`${mod.title} on a ${bike}`}
        breadcrumbs={[{ label: "Modifications", href: "/modifications" }, { label: mod.title }]}
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <Button asChild variant="brand" size="xl">
            <a href="#enquire">
              Plan a similar build <ArrowDown data-icon="inline-end" />
            </a>
          </Button>
          {mod.isSample && <DemoBadge label="Sample build" className="h-7 px-3 text-[0.8125rem]" />}
        </div>
      </PageHeader>

      <section aria-label="Build facts" className="border-b border-line bg-ink-2">
        <dl className="container-x grid divide-y divide-line sm:grid-flow-col sm:auto-cols-fr sm:divide-x sm:divide-y-0">
          {facts.map((f) => (
            <div key={f.label} className="flex items-baseline justify-between gap-6 py-4 sm:block sm:px-8 sm:py-7 sm:first:pl-0">
              <dt className="type-label text-text-muted">{f.label}</dt>
              <dd className="type-h4 text-right sm:mt-1 sm:text-left">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Section aria-labelledby="build-title">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr] lg:gap-20">
          <div>
            <SectionHeading id="build-title" title="The build" />
            <div className="type-lead mt-8 max-w-[65ch] space-y-5 text-text-muted">
              {paragraphs.length ? (
                paragraphs.map((p, n) => (
                  <p key={n} className={cn(n === 0 && "text-white")}>
                    {p}
                  </p>
                ))
              ) : (
                <p>{mod.summary}</p>
              )}
            </div>
          </div>

          <div className="card-surface p-6 sm:p-8 lg:sticky lg:top-28 lg:self-start">
            <h2 className="type-h3">Parts used</h2>
            {mod.partsUsed.length === 0 ? (
              <p className="type-body mt-3 text-text-muted">Parts list to be confirmed.</p>
            ) : (
              <>
                <p className="type-small mt-2 text-text-muted">
                  Each link searches the shop. Results may not match every part exactly.
                </p>
                <ul className="mt-5 divide-y divide-line border-t border-line">
                  {mod.partsUsed.map((part) => (
                    <li key={part}>
                      <Link
                        href={`/shop?q=${encodeURIComponent(part)}`}
                        className="group flex min-h-12 items-center justify-between gap-4 py-3 text-[0.9375rem] transition-colors hover:text-brand"
                      >
                        <span className="min-w-0 break-words">{part}</span>
                        <Search className="size-4 shrink-0 text-text-muted transition-colors group-hover:text-brand" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </Section>

      <Section aria-labelledby="photos-title" tone="ink-2">
        <SectionHeading id="photos-title" title="Photos" />
        <PhotoGrid photos={gallery} title={`${mod.title} gallery`} className="mt-10 sm:mt-14" />
      </Section>

      <Section id="enquire" aria-labelledby="enquire-title" className="scroll-mt-16 md:scroll-mt-20">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
          <RevealGroup>
            <RevealItem>
              <SectionHeading
                id="enquire-title"
                title="Plan a similar build"
                description="Tell us about your bike and what you want. We will come back with parts, a timeline and a quote."
              />
              {/* without a number the button would only lead away from the form beside it */}
              {resolveWhatsAppNumber(whatsappNumber) && (
                <WhatsAppButton
                  whatsappNumber={whatsappNumber}
                  message={generalEnquiryMessage(`a build like "${mod.title}"`)}
                  label="Chat on WhatsApp"
                  variant="outline-light"
                  size="lg"
                  className="mt-8"
                />
              )}
            </RevealItem>
          </RevealGroup>
          <EnquiryForm
            type="MODIFICATION"
            idPrefix="mod"
            defaultBikeModel={bike}
            defaultSubject={`Build enquiry: ${mod.title}`}
            defaultMessage={`I'd like to plan a build similar to "${mod.title}".`}
            submitLabel="Send build enquiry"
            successTitle="Build enquiry sent"
            messageLabel="What would you like done?"
          />
        </div>
      </Section>

      {next && (
        <nav aria-label="More builds" className={cn("grid gap-px border-t border-line bg-line", others[0] && "md:grid-cols-2")}>
          {others[0] && <OtherBuild mod={others[0]} direction="Previous" />}
          <OtherBuild mod={next} direction="Next" />
        </nav>
      )}
    </>
  );
}
