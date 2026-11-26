import type { Metadata } from "next";
import Link from "next/link";
import { BikeSelector } from "@/components/bike/bike-selector";
import { ModelCard } from "@/components/bike/model-card";
import { PageHeader } from "@/components/shared/page-header";
import { Reveal } from "@/components/shared/reveal";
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
        title="Your bike. Your style."
        description="Find accessories made specifically for your machine. Fitment shown is sample data; confirm with Onespot before purchase."
        breadcrumbs={[{ label: "Shop by bike" }]}
      >
        <BikeSelector brands={brands} variant="hero" className="max-w-5xl" />
      </PageHeader>

      <section aria-label="Brands" className="border-b border-line">
        <div className="container-x py-5">
          <ul className="flex flex-wrap gap-2">
            {brands.map((b) => (
              <li key={b.slug}>
                <a
                  href={`#${b.slug}`}
                  className="inline-flex h-9 items-center rounded-sm border border-line px-3 font-heading text-xs font-semibold uppercase tracking-[0.14em] transition-colors hover:border-brand hover:text-brand"
                >
                  {b.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="container-x divide-y divide-line py-6">
        {brands.map((b) => (
          <section key={b.slug} id={b.slug} aria-labelledby={`brand-${b.slug}`} className="scroll-mt-28 py-14 sm:py-16">
            <Reveal>
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow mb-3">{b.country ?? "Brand"}</p>
                  <h2 id={`brand-${b.slug}`} className="display text-3xl sm:text-4xl">
                    {b.name}
                  </h2>
                </div>
                <Link
                  href={`/shop-by-bike/${b.slug}`}
                  className="font-heading text-xs font-semibold uppercase tracking-[0.18em] underline-offset-4 hover:text-brand hover:underline"
                >
                  All {b.name} models
                </Link>
              </div>
            </Reveal>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {b.models.map((m) => (
                <li key={m.slug}>
                  <ModelCard brand={b} model={m} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
