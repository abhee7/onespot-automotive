import type { Metadata } from "next";
import { BikeSelector } from "@/components/bike/bike-selector";
import { GarageStrip } from "@/components/bike/garage-strip";
import { ModelRow } from "@/components/bike/model-card";
import { ArrowLink } from "@/components/shared/arrow-link";
import { Chip } from "@/components/shared/chip";
import { PageHeader } from "@/components/shared/page-header";
import { getBikeBrands } from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop by bike",
  description: "Pick your motorcycle brand, model and year to find accessories selected for your machine.",
};

export default async function ShopByBikePage() {
  const brands = await getBikeBrands();
  return (
    <>
      <PageHeader
        eyebrow="Shop by bike"
        title="Start with your motorcycle"
        description="Choose the manufacturer, model and year to see the products listed for it. Always confirm fitment with Onespot before purchase."
        breadcrumbs={[{ label: "Shop by bike" }]}
      >
        <BikeSelector brands={brands} variant="hero" className="max-w-6xl" />
        <GarageStrip />
      </PageHeader>

      <div className="container-x section-y-sm">
        <nav aria-label="Manufacturers">
          <ul className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {brands.map((b) => (
              <li key={b.slug}>
                <Chip href={`#${b.slug}`}>{b.name}</Chip>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-8 sm:mt-10">
          {brands.map((b) => (
            <section
              key={b.slug}
              id={b.slug}
              aria-labelledby={`brand-${b.slug}`}
              className="grid scroll-mt-28 gap-x-16 gap-y-6 border-t border-line py-10 sm:py-14 lg:grid-cols-[17rem_minmax(0,1fr)]"
            >
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 lg:flex-col lg:items-start lg:justify-start">
                <div>
                  <h2 id={`brand-${b.slug}`} className="display type-h2">
                    {b.name}
                  </h2>
                  <p className="type-small mt-2 text-text-muted">
                    {b.country ? `${b.country} · ` : ""}
                    <span className="tabular-nums">{b.models.length}</span> {b.models.length === 1 ? "model" : "models"}
                  </p>
                </div>
                <ArrowLink href={`/shop-by-bike/${b.slug}`}>
                  View {b.name}
                </ArrowLink>
              </div>
              <ul className="grid content-start gap-x-10 sm:grid-cols-2">
                {b.models.map((m) => (
                  <li key={m.slug}>
                    <ModelRow brand={b} model={m} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
