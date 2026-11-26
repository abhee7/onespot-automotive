import Link from "next/link";
import { Quote } from "lucide-react";
import { DemoBadge } from "@/components/shared/demo-badge";
import { RatingStars } from "@/components/shared/rating-stars";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import type { ReviewDTO } from "@/types";

export function Reviews({ reviews }: { reviews: ReviewDTO[] }) {
  if (reviews.length === 0) return null;
  return (
    <section aria-label="Customer reviews" className="border-t border-line bg-surface/40 py-20 sm:py-28">
      <div className="container-x">
        <Reveal>
          <SectionHeading
            eyebrow="Reviews"
            title="Words from the road"
            description="Sample reviews shown until verified customer reviews are supplied."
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
                  <footer className="mt-6 border-t border-line pt-4 text-sm">
                    <p className="font-heading font-semibold">
                      {r.authorName}
                      {r.authorCity && <span className="font-normal text-text-muted"> · {r.authorCity}</span>}
                    </p>
                    {r.product && (
                      <Link
                        href={`/products/${r.product.slug}`}
                        className="mt-1 inline-block text-xs text-text-muted underline-offset-4 transition-colors hover:text-brand hover:underline"
                      >
                        on {r.product.name}
                      </Link>
                    )}
                  </footer>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
