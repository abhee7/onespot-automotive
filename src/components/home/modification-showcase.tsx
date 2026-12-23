import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ArrowLink } from "@/components/shared/arrow-link";
import { DemoBadge } from "@/components/shared/demo-badge";
import { MediaFrame } from "@/components/shared/media-frame";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { imageUrl } from "@/lib/format";
import { generalEnquiryMessage } from "@/lib/whatsapp";
import type { ImageDTO, ModificationDTO } from "@/types";

type ModificationShowcaseProps = { mods: ModificationDTO[]; gallery: ImageDTO[]; whatsappNumber: string | null };

const photoAlt = (m: ModificationDTO) => `${m.title}: ${m.bikeMake} ${m.bikeModel}`;

/** Modification gallery: published builds and gallery photos only. With neither, it says so and offers a conversation. */
export function ModificationShowcase({ mods, gallery, whatsappNumber }: ModificationShowcaseProps) {
  const [lead, ...rest] = mods;
  const photos = gallery.slice(0, 6);
  const empty = !lead && photos.length === 0;
  return (
    <Section aria-labelledby="modifications-title">
      <Reveal>
        <SectionHeading
          id="modifications-title"
          eyebrow="Modifications"
          title="Built around the rider"
          description="Custom work and installations from the Onespot workshop."
          action={empty ? undefined : { href: "/our-work", label: "See our work" }}
        />
      </Reveal>

      {empty && (
        <Reveal className="mt-10 sm:mt-14" delay={0.05}>
          <div className="grid gap-8 rounded-panel border border-line bg-surface p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16 lg:p-14">
            <div className="max-w-2xl">
              <h3 className="type-h3">No builds published yet</h3>
              <p className="type-body mt-3 text-text-muted">
                We only show our own finished work here, and the photos are still being put together. If you are planning a modification or an
                installation, tell us about the bike and we will talk it through with you.
              </p>
              <ArrowLink href="/modifications" className="mt-4">
                What we can do
              </ArrowLink>
            </div>
            <WhatsAppButton
              whatsappNumber={whatsappNumber}
              message={generalEnquiryMessage("a modification or custom build")}
              label="Ask about a modification"
              variant="outline-light"
              size="xl"
              className="w-full sm:w-fit"
            />
          </div>
        </Reveal>
      )}

      {lead && (
        <Reveal className="mt-10 sm:mt-14" delay={0.05}>
          <article className="group relative isolate flex min-h-[30rem] flex-col justify-end overflow-hidden rounded-panel border border-line bg-surface sm:min-h-[36rem]">
            <Image
              src={imageUrl(lead.coverImage, 2000)}
              alt={photoAlt(lead)}
              fill
              sizes="(min-width: 1440px) 1344px, 100vw"
              className="-z-20 object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.03]"
            />
            <div aria-hidden="true" className="scrim-bottom absolute inset-0 -z-10" />
            <div className="flex flex-col gap-6 p-5 sm:p-10 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
              <div className="max-w-2xl">
                <p className="flex flex-wrap items-center gap-3">
                  <span className="eyebrow">{lead.buildType}</span>
                  {lead.isSample && <DemoBadge label="Sample build" />}
                </p>
                <h3 className="display type-h2 mt-4">
                  <Link href={`/modifications/${lead.slug}`} className="after:absolute after:inset-0 after:content-['']">
                    {lead.title}
                  </Link>
                </h3>
                <p className="type-body mt-3 text-white/85">{lead.summary}</p>
              </div>
              <p className="flex shrink-0 items-center gap-3 font-heading text-[0.9375rem] font-medium">
                {lead.bikeMake} {lead.bikeModel}
                <ArrowRight className="size-5 text-brand transition-transform duration-300 ease-out-expo group-hover:translate-x-1" aria-hidden="true" />
              </p>
            </div>
          </article>
        </Reveal>
      )}

      {rest.length > 0 && (
        <ul className="scrollbar-none -mx-5 mt-4 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
          {rest.slice(0, 3).map((m) => (
            <li key={m.id} className="group relative w-[78%] shrink-0 snap-start sm:w-[46%] lg:w-auto">
              <MediaFrame src={m.coverImage} alt={photoAlt(m)} sizes="(min-width: 1024px) 33vw, 80vw" maxWidth={1000} scrim="bottom" zoom>
                <div className="absolute inset-x-0 bottom-0 p-5">
                  {m.isSample && <DemoBadge label="Sample build" className="mb-3" />}
                  <h3 className="type-h4">
                    <Link href={`/modifications/${m.slug}`} className="after:absolute after:inset-0 after:content-['']">
                      {m.title}
                    </Link>
                  </h3>
                  <p className="type-small mt-1 text-white/80">
                    {m.bikeMake} {m.bikeModel}
                  </p>
                </div>
              </MediaFrame>
            </li>
          ))}
        </ul>
      )}

      {photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-6">
          {photos.map((img, i) => (
            <li key={`${img.url}-${i}`}>
              <Link href="/our-work" className="group block rounded-card" aria-label={`${img.alt || "Workshop photo"}: see our work`}>
                <MediaFrame src={img.url} alt="" ratio="square" sizes="(min-width: 1024px) 16vw, 33vw" maxWidth={600} zoom />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
