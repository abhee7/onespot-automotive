import type { Metadata } from "next";
import Link from "next/link";
import { Quote } from "lucide-react";
import { PortfolioGallery, type PortfolioItem } from "@/components/modifications/portfolio-gallery";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/shared/demo-badge";
import { PageHeader } from "@/components/shared/page-header";
import { RatingStars } from "@/components/shared/rating-stars";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { getStoreSettings } from "@/lib/settings";
import { generalEnquiryMessage } from "@/lib/whatsapp";
import { getGalleryImages, getModifications, getReviews } from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Our work",
  description: "A gallery of sample modification builds and workshop imagery from Onespot Automotive, Pune.",
};

const key = (u: string) => u.split("?")[0];

export default async function OurWorkPage() {
  const [mods, gallery, reviews, settings] = await Promise.all([
    getModifications(),
    getGalleryImages(18),
    getReviews({ limit: 6 }),
    getStoreSettings(),
  ]);

  const seen = new Set<string>();
  const items: PortfolioItem[] = [];
  const push = (it: PortfolioItem) => {
    if (seen.has(key(it.url))) return;
    seen.add(key(it.url));
    items.push(it);
  };
  for (const m of mods) {
    push({ url: m.coverImage, alt: `${m.title} on a ${m.bikeMake} ${m.bikeModel}`, type: m.buildType, caption: m.title });
    for (const img of m.images) push({ url: img.url, alt: img.alt || m.title, type: m.buildType, caption: m.title });
  }
  for (const g of gallery) push({ url: g.url, alt: g.alt, type: "Workshop" });

  return (
    <>
      <PageHeader
        eyebrow="Portfolio"
        title="Our work"
        description="A look at sample builds and workshop moments. Imagery shown here is sample content for presentation."
        breadcrumbs={[{ label: "Our work" }]}
      />

      <section aria-label="Gallery" className="py-16 sm:py-24">
        <div className="container-x">
          {items.length === 0 ? (
            <p className="rounded-md border border-dashed border-line p-12 text-center text-sm text-text-muted">
              Our gallery will appear here soon.
            </p>
          ) : (
            <PortfolioGallery items={items} />
          )}
        </div>
      </section>

      {reviews.length > 0 && (
        <section aria-label="Testimonials" className="border-t border-line bg-surface/40 py-20 sm:py-28">
          <div className="container-x">
            <Reveal>
              <SectionHeading
                eyebrow="Testimonials"
                title="Words from the road"
                description="Sample testimonials shown until verified customer reviews are supplied."
              />
            </Reveal>
            <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r, i) => (
                <li key={r.id}>
                  <Reveal delay={(i % 3) * 0.06} className="h-full">
                    <article className="flex h-full flex-col rounded-md border border-line bg-ink p-6 sm:p-7">
                      <div className="flex items-center justify-between gap-3">
                        <RatingStars value={r.rating} />
                        <DemoBadge label="Sample review" />
                      </div>
                      <Quote className="mt-6 size-5 text-brand" aria-hidden="true" />
                      {r.title && <h3 className="mt-3 font-heading text-lg font-semibold leading-snug">{r.title}</h3>}
                      <p className="mt-3 flex-1 text-sm leading-relaxed text-text-muted">{r.body}</p>
                      <p className="mt-6 border-t border-line pt-4 font-heading text-sm font-semibold">
                        {r.authorName}
                        {r.authorCity && <span className="font-normal text-text-muted"> · {r.authorCity}</span>}
                      </p>
                    </article>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section aria-label="Plan your build" className="border-t border-line py-20 sm:py-28">
        <div className="container-x flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow mb-5">Your bike next</p>
            <h2 className="display text-5xl sm:text-7xl">
              Start a build<span className="text-brand">.</span>
            </h2>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <WhatsAppButton
              whatsappNumber={settings.whatsappNumber}
              message={generalEnquiryMessage("starting a build")}
              label="Chat on WhatsApp"
              variant="brand"
              size="xl"
            />
            <Button asChild variant="outline-light" size="xl">
              <Link href="/modifications">Our services</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
