import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BikeActions } from "@/components/bike/bike-actions";
import { BikeEmpty } from "@/components/bike/bike-empty";
import { modelHref } from "@/components/bike/model-card";
import { buildHref } from "@/components/build/build-href";
import { PowertronicBikeCard } from "@/components/powertronic/bike-card";
import { ArrowLink } from "@/components/shared/arrow-link";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { Chip } from "@/components/shared/chip";
import { MediaFrame } from "@/components/shared/media-frame";
import { ShopBrowser } from "@/components/shop/shop-browser";
import { imageUrl } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { countProductsForBike, getBikeBrands, getBikeCategoryFacets, getBikeSelection } from "@/services/catalog";
import { getFitmentsForMotorcycle } from "@/services/powertronic";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/shop-by-bike/[brand]/[model]/[year]">): Promise<Metadata> {
  const { brand, model, year } = await params;
  const sel = await getBikeSelection(brand, model, Number(year));
  if (!sel) return { title: "Bike not found" };
  const title = `Accessories for ${sel.brand.name} ${sel.model.model} (${sel.year})`;
  const description = `Motorcycle accessories selected for the ${sel.year} ${sel.brand.name} ${sel.model.model}. Confirm fitment with Onespot before purchase.`;
  return {
    title,
    description,
    openGraph: { title, description, images: sel.model.imageUrl ? [imageUrl(sel.model.imageUrl, 1200)] : undefined },
  };
}

export default async function BikeListingPage({
  params,
  searchParams,
}: PageProps<"/shop-by-bike/[brand]/[model]/[year]">) {
  const [{ brand, model, year }, sp] = await Promise.all([params, searchParams]);
  const sel = await getBikeSelection(brand, model, Number(year));
  if (!sel) notFound();

  const [brands, facets, total, settings, powertronic] = await Promise.all([
    getBikeBrands(),
    getBikeCategoryFacets(sel.model.slug, sel.year),
    countProductsForBike(sel.model.slug, sel.year),
    getStoreSettings(),
    getFitmentsForMotorcycle(sel.model.slug, sel.year),
  ]);
  const label = `${sel.brand.name} ${sel.model.model} ${sel.year}`;
  const basePath = `/shop-by-bike/${sel.brand.slug}/${sel.model.modelSlug}/${sel.year}`;
  const facts = [
    ["Manufacturer", sel.brand.name],
    ["Model year", String(sel.year)],
    ["Segment", sel.model.segment],
    ["Engine", sel.model.engineCc ? `${sel.model.engineCc} cc` : null],
    ["Products listed", String(total)],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <>
      <section aria-labelledby="bike-title" className="border-b border-line bg-ink-2">
        <div className="container-x grid gap-x-16 gap-y-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_30rem] lg:items-end">
          <div>
            <Breadcrumbs
              className="mb-8"
              items={[
                { label: "Shop by bike", href: "/shop-by-bike" },
                { label: sel.brand.name, href: `/shop-by-bike/${sel.brand.slug}` },
                { label: sel.model.model, href: modelHref(sel.brand.slug, sel.model.modelSlug) },
                { label: String(sel.year) },
              ]}
            />
            <p className="eyebrow mb-4">Selected motorcycle</p>
            <h1 id="bike-title" className="display type-h1">
              Accessories for your <span className="text-brand">{sel.model.model}</span>
            </h1>
            <dl className="mt-7 grid grid-cols-2 gap-x-8 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-10">
              {facts.map(([name, value]) => (
                <div key={name}>
                  <dt className="type-label text-text-muted">{name}</dt>
                  <dd className="mt-1 font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8">
              <BikeActions selection={sel} brands={brands} />
            </div>
          </div>
          {sel.model.imageUrl && (
            <figure className="hidden lg:block">
              <MediaFrame src={sel.model.imageUrl} alt="" ratio="3/2" sizes="480px" maxWidth={960} />
              <figcaption className="mt-2.5 text-[0.8125rem] text-text-muted">Photo is illustrative and may not show the exact model.</figcaption>
            </figure>
          )}
        </div>
      </section>

      <section aria-label="Model year" className="border-b border-line">
        <div className="container-x flex flex-col gap-x-10 gap-y-3 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className="type-label shrink-0 text-text-muted">Model year</span>
            <ul className="scrollbar-none flex min-w-0 gap-2 overflow-x-auto p-1">
              {sel.model.years.map((y) => (
                <li key={y}>
                  <Chip href={`/shop-by-bike/${sel.brand.slug}/${sel.model.modelSlug}/${y}`} active={y === sel.year} className="tabular-nums">
                    {y}
                  </Chip>
                </li>
              ))}
            </ul>
          </div>
          {total > 0 && (
            <ArrowLink href={buildHref({ brandSlug: sel.brand.slug, modelSlug: sel.model.modelSlug, year: sel.year })}>Plan a build for this bike</ArrowLink>
          )}
        </div>
      </section>

      <PowertronicBikeCard matches={powertronic} year={sel.year} />

      <ShopBrowser
        basePath={basePath}
        searchParams={sp}
        fixedBike={{ slug: sel.model.slug, year: sel.year }}
        facets={facets}
        emptyFallback={<BikeEmpty bikeLabel={label} whatsappNumber={settings.whatsappNumber} />}
      />

      <p className="container-x type-small pb-16 text-text-muted">
        Fitment is marked verified only once Onespot has confirmed it. Please confirm fitment with Onespot before purchase.
      </p>
    </>
  );
}
