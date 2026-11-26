import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandLogoGrid } from "@/components/brand/brand-logo-grid";
import { Reveal } from "@/components/shared/reveal";
import type { BrandDTO } from "@/types";

const HOME_LIMIT = 18; // three rows on desktop

/** Homepage "BRANDS WE DEAL IN" — white editorial band with real logo artwork. */
export function BrandsWeDealIn({ brands }: { brands: BrandDTO[] }) {
  if (brands.length === 0) return null;
  const shown = brands.slice(0, HOME_LIMIT);
  return (
    <section aria-labelledby="brands-title" className="bg-white py-16 text-ink sm:py-24">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Brands</p>
              <h2 id="brands-title" className="display mt-4 text-4xl text-ink sm:text-5xl lg:text-6xl">
                Brands we deal in<span className="text-brand">.</span>
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-neutral-600 sm:text-base">
                Riding gear, helmets, lighting, protection and performance parts from names riders trust.
              </p>
            </div>
            <Link
              href="/brands"
              className="group inline-flex items-center gap-2 self-start font-heading text-xs font-semibold uppercase tracking-[0.18em] text-ink underline-offset-8 hover:underline sm:self-auto"
            >
              View all brands
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
        <div className="mt-10 sm:mt-14">
          <BrandLogoGrid brands={shown} />
        </div>
      </div>
    </section>
  );
}
