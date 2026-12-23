import type { Metadata } from "next";
import { BuildCta } from "@/components/modifications/build-cta";
import { PortfolioEmpty } from "@/components/modifications/portfolio-empty";
import { PortfolioGallery, type PortfolioItem } from "@/components/modifications/portfolio-gallery";
import { RevealGroup, RevealItem } from "@/components/motion/reveal-group";
import { ArrowLink } from "@/components/shared/arrow-link";
import { DemoBadge } from "@/components/shared/demo-badge";
import { PageHeader } from "@/components/shared/page-header";
import { RatingStars } from "@/components/shared/rating-stars";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { getStoreSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { getGalleryImages, getModifications, getReviews } from "@/services/catalog";
import type { ReviewDTO } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Our work",
  description: "Completed modification builds and workshop imagery from Onespot Automotive, Pune.",
};

const key = (u: string) => u.split("?")[0];

/** Two or three cards to a row on desktop, so every row is full. */
const reviewWide = (i: number, count: number) => (count === 5 ? i < 2 : count % 3 !== 0);

function ReviewCard({ review: r, large = false }: { review: ReviewDTO; large?: boolean }) {
  return (
    <article className="card-surface flex h-full flex-col p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RatingStars value={r.rating} />
        {r.isSample && <DemoBadge label="Sample review" />}
      </div>
      {r.title && <h3 className={cn("mt-6", large ? "type-h3" : "type-h4")}>{r.title}</h3>}
      <p className={cn("mt-3 flex-1 text-text-muted", large ? "type-lead" : "type-body")}>{r.body}</p>
      <p className="type-label mt-6 border-t border-line pt-4 text-white">
        {r.authorName}
        {r.authorCity && <span className="text-text-muted">, {r.authorCity}</span>}
      </p>
    </article>
  );
}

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
    const build = { type: m.buildType, caption: m.title, isSample: m.isSample };
    push({ url: m.coverImage, alt: `${m.title} on a ${m.bikeMake} ${m.bikeModel}`, ...build });
    for (const img of m.images) push({ url: img.url, alt: img.alt || m.title, ...build });
  }
  for (const g of gallery) push({ url: g.url, alt: g.alt, type: "Workshop" });

  return (
    <>
      <PageHeader
        eyebrow="Portfolio"
        title="Our work"
        description="A look at our completed builds and workshop moments."
        breadcrumbs={[{ label: "Our work" }]}
      />

      <Section aria-label="Gallery" space="sm" className="pb-16 sm:pb-24">
        {items.length === 0 ? (
          <PortfolioEmpty whatsappNumber={settings.whatsappNumber} />
        ) : (
          <>
            <PortfolioGallery items={items} />
            {mods.length > 0 && (
              <ArrowLink href="/modifications" className="mt-8">
                Read about each build
              </ArrowLink>
            )}
          </>
        )}
      </Section>

      {reviews.length > 0 && (
        <Section aria-labelledby="reviews-title" tone="ink-2">
          <SectionHeading id="reviews-title" title="Words from the road" />
          <RevealGroup as="ul" className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-2 lg:grid-cols-6">
            {reviews.map((r, i) => (
              <RevealItem key={r.id} as="li" index={i} className={reviewWide(i, reviews.length) ? "lg:col-span-3" : "lg:col-span-2"}>
                <ReviewCard review={r} large={reviewWide(i, reviews.length)} />
              </RevealItem>
            ))}
          </RevealGroup>
        </Section>
      )}

      {/* with no photos yet, the empty state above already has the contact action */}
      {items.length > 0 && (
        <BuildCta
          title="Your bike next"
          text="Tell us what you ride and what you would like to change. We plan it with you before any work starts."
          whatsappNumber={settings.whatsappNumber}
          topic="starting a build"
        />
      )}
    </>
  );
}
