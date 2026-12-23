import Link from "next/link";
import { DemoBadge } from "@/components/shared/demo-badge";
import { RatingStars } from "@/components/shared/rating-stars";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { SHOP_MAP } from "@/lib/site";
import { cn } from "@/lib/utils";
import type { ReviewDTO } from "@/types";

/** Approved reviews from the database. Sample reviews keep their label; without any, a short honest note. */
export function Reviews({ reviews }: { reviews: ReviewDTO[] }) {
  if (reviews.length === 0) {
    return (
      <Section space="sm" aria-labelledby="reviews-title">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-12">
          <div className="max-w-2xl">
            <h2 id="reviews-title" className="type-h3">
              No customer reviews here yet
            </h2>
            <p className="type-body mt-2 text-text-muted">We will show reviews once customers have sent them to us. Until then, you can look us up on Google.</p>
          </div>
          <a
            href={SHOP_MAP.placeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center font-heading text-[0.9375rem] font-medium underline underline-offset-[6px] transition-colors hover:text-brand"
          >
            Onespot on Google Maps
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </Section>
    );
  }
  return (
    <Section aria-labelledby="reviews-title">
      <Reveal>
        <SectionHeading id="reviews-title" eyebrow="Reviews" title="Words from the road" />
      </Reveal>
      <ul className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-2 lg:grid-cols-3">
        {reviews.map((r, i) => (
          <li key={r.id} className={cn(i === 0 && reviews.length > 3 && "md:col-span-2")}>
            <Reveal delay={(i % 3) * 0.06} className="h-full">
              <article className="card-surface flex h-full flex-col p-6 sm:p-7">
                <div className="flex min-h-6 items-center justify-between gap-3">
                  <RatingStars value={r.rating} size={16} />
                  {r.isSample && <DemoBadge label="Sample review" />}
                </div>
                {r.title && <h3 className="type-h3 mt-5">{r.title}</h3>}
                <p className="type-body mt-3 flex-1 text-white/85">{r.body}</p>
                <footer className="mt-6 border-t border-line pt-4">
                  <p className="font-heading text-[0.9375rem] font-medium">
                    {r.authorName}
                    {r.authorCity && <span className="font-normal text-text-muted">, {r.authorCity}</span>}
                  </p>
                  {r.product && (
                    <Link
                      href={`/products/${r.product.slug}`}
                      className="type-small mt-1 inline-flex min-h-11 items-center text-text-muted underline-offset-4 transition-colors hover:text-brand hover:underline sm:min-h-0"
                    >
                      About {r.product.name}
                    </Link>
                  )}
                </footer>
              </article>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}
