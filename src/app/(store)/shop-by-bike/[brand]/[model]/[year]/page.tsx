import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BikeActions } from "@/components/bike/bike-actions";
import { BikeEmpty } from "@/components/bike/bike-empty";
import { PowertronicBikeCard } from "@/components/powertronic/bike-card";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ShopBrowser } from "@/components/shop/shop-browser";
import { imageUrl } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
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

  return (
    <>
      <section aria-labelledby="bike-title" className="relative isolate overflow-hidden border-b border-line bg-surface">
        {sel.model.imageUrl && (
          <>
            <Image
              src={imageUrl(sel.model.imageUrl, 1920)}
              alt={`${sel.brand.name} ${sel.model.model}`}
              fill
              priority
              sizes="100vw"
              className="-z-20 object-cover opacity-55"
            />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/60 to-ink/30" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/80 via-ink/20 to-transparent" />
          </>
        )}
        <div className="container-x pb-14 pt-16 sm:pb-20 sm:pt-24">
          <Breadcrumbs
            className="mb-8"
            items={[
              { label: "Shop by bike", href: "/shop-by-bike" },
              { label: sel.brand.name, href: `/shop-by-bike/${sel.brand.slug}` },
              { label: `${sel.model.model} ${sel.year}` },
            ]}
          />
          <p className="eyebrow mb-4">
            {sel.brand.name} · {sel.model.model} · Model year {sel.year}
          </p>
          <h1 id="bike-title" className="display max-w-5xl text-5xl sm:text-6xl lg:text-8xl">
            Accessories for your
            <br />
            <span className="text-brand">{sel.model.model}</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">
            Discover accessories selected for your motorcycle.
          </p>
          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4 text-sm">
            {sel.model.segment && (
              <div>
                <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Segment</dt>
                <dd className="mt-1 font-medium">{sel.model.segment}</dd>
              </div>
            )}
            {sel.model.engineCc && (
              <div>
                <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Engine</dt>
                <dd className="mt-1 font-medium tabular-nums">{sel.model.engineCc} cc</dd>
              </div>
            )}
            <div>
              <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Compatible accessories</dt>
              <dd className="mt-1 font-medium tabular-nums" aria-live="polite">
                {total}
              </dd>
            </div>
          </dl>
          <div className="mt-8">
            <BikeActions selection={sel} brands={brands} />
          </div>
        </div>
      </section>

      <section aria-label="Model year" className="border-b border-line">
        <div className="container-x flex flex-wrap items-center gap-3 py-5">
          <span className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">Model year</span>
          <ul className="flex flex-wrap gap-2">
            {sel.model.years.map((y) => (
              <li key={y}>
                <Link
                  href={`/shop-by-bike/${sel.brand.slug}/${sel.model.modelSlug}/${y}`}
                  aria-current={y === sel.year ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 items-center rounded-sm border px-3 font-heading text-xs font-semibold tabular-nums tracking-[0.1em] transition-colors",
                    y === sel.year ? "border-brand bg-brand text-ink" : "border-line hover:border-white",
                  )}
                >
                  {y}
                </Link>
              </li>
            ))}
          </ul>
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

      <p className="container-x pb-16 text-xs text-text-muted">
        Fitment is marked verified only once Onespot has confirmed it. Please confirm fitment with Onespot before purchase.
      </p>
    </>
  );
}
