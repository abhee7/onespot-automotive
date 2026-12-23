import { BrandLogoGrid } from "@/components/brand/brand-logo-grid";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import type { BrandDTO } from "@/types";

const HOME_LIMIT = 18; // three rows on desktop

/** Brands from the database that have a logo, in the admin's display order. */
export function BrandsWeDealIn({ brands }: { brands: BrandDTO[] }) {
  if (brands.length === 0) return null;
  return (
    <Section tone="ink-2" aria-labelledby="brands-title">
      <Reveal>
        <SectionHeading
          id="brands-title"
          eyebrow="Brands"
          title="Brands we deal in"
          description="Riding gear, helmets, lighting, protection and performance parts."
          action={{ href: "/brands", label: "View all brands" }}
        />
      </Reveal>
      {/* four rows are enough on a phone; "View all brands" has the rest */}
      <Reveal className="mt-10 max-sm:[&_li:nth-child(n+9)]:hidden sm:mt-14" delay={0.05}>
        <BrandLogoGrid brands={brands.slice(0, HOME_LIMIT)} />
      </Reveal>
    </Section>
  );
}
