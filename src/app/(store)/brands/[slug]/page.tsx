import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { CompareBar } from "@/components/compare/compare-bar";
import { EcuCollectionCards } from "@/components/ecu/collection-cards";
import { ProductGrid } from "@/components/products/product-grid";
import { ArrowLink } from "@/components/shared/arrow-link";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { PowertronicBrandBlock } from "@/components/powertronic/brand-block";
import { CatalogueEmpty } from "@/components/shared/catalogue-empty";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/section";
import { NothingListed } from "@/components/shop/nothing-listed";
import { Pagination } from "@/components/shop/pagination";
import { productCountLabel } from "@/components/shop/product-count";
import { EMPTY_STATE, parseUrlState } from "@/components/shop/shop-query";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { getStoreSettings } from "@/lib/settings";
import { getBrandBySlug, getBrands, getProducts, getPublicProductCount } from "@/services/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/brands/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getBrandBySlug(slug);
  if (!brand) return { title: "Brand not found" };
  return {
    title: `${brand.name} — products & accessories`,
    description: brand.description ?? `${brand.name} motorcycle accessories at Onespot Automotive, Pune.`,
  };
}

const PER_PAGE = 24;

export default async function BrandPage({ params, searchParams }: PageProps<"/brands/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const brand = await getBrandBySlug(slug);
  if (!brand) notFound();
  const { page } = parseUrlState(sp);

  const [result, settings, brands, overall] = await Promise.all([
    getProducts({ brand: [brand.slug], perPage: PER_PAGE, page, sort: "featured" }),
    getStoreSettings(),
    getBrands(),
    getPublicProductCount(),
  ]);

  const stocked = brands.filter((b) => b.productCount > 0 && b.slug !== brand.slug);

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-line bg-ink-2">
        <div className="container-x py-10 sm:py-14 lg:py-16">
          <Breadcrumbs items={[{ label: "Brands", href: "/brands" }, { label: brand.name }]} />
          <div className="mt-8 grid items-center gap-8 md:grid-cols-[1.4fr_1fr] md:gap-14 lg:grid-cols-[1.6fr_1fr]">
            <div className="min-w-0">
              <p className="eyebrow">Brand we deal in</p>
              <h1 className="display type-h1 mt-4">{brand.name}</h1>
              {brand.description ? <p className="type-lead mt-5 max-w-2xl text-text-muted">{brand.description}</p> : null}
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1 text-[0.9375rem]">
                <span className="font-medium tabular-nums">{productCountLabel(result.total)}</span>
                {brand.country ? <span className="text-text-muted">{brand.country}</span> : null}
                {brand.website ? (
                  <a
                    href={brand.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 text-text-muted underline-offset-4 transition-colors hover:text-white hover:underline"
                  >
                    Official website <ExternalLink className="size-4" aria-hidden="true" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : null}
              </div>
            </div>
            {brand.logoUrl ? (
              <div className="order-first flex h-32 w-full max-w-72 items-center justify-center rounded-panel bg-white sm:h-40 md:order-none md:h-56 md:max-w-none lg:h-64">
                <div className="relative h-[56%] w-[72%]">
                  <Image
                    src={brand.logoUrl}
                    alt={`${brand.name} logo`}
                    fill
                    preload
                    sizes="(min-width: 768px) 35vw, 288px"
                    className="object-contain"
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {brand.slug === POWERTRONIC.brandSlug && (
        <>
          <PowertronicBrandBlock />
          <EcuCollectionCards />
        </>
      )}

      <Section space="sm" aria-labelledby="brand-products">
        <h2 id="brand-products" className={result.total > 0 ? "type-h3" : "sr-only"}>
          {brand.name} products
        </h2>
        {result.total > 0 ? (
          <>
            {result.items.length > 0 ? (
              <ProductGrid products={result.items} priorityCount={4} className="mt-6" />
            ) : (
              <EmptyState
                className="mt-6"
                title="There is nothing on this page"
                description={`${brand.name} has ${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"} of products.`}
                action={{ href: `/brands/${brand.slug}`, label: "Go to the first page" }}
              />
            )}
            {result.items.length > 0 && (
              <Pagination
                basePath={`/brands/${brand.slug}`}
                state={{ ...EMPTY_STATE, page: result.page }}
                page={result.page}
                pageCount={result.pageCount}
              />
            )}
          </>
        ) : overall > 0 ? (
          <NothingListed
            title={`No ${brand.name} products listed yet`}
            text={`We deal in ${brand.name}, but have nothing from them online at the moment. Tell us the model you are after and we will check price and availability.`}
            whatsappNumber={settings.whatsappNumber}
            whatsappMessage={`Hi Onespot Automotive, I'm looking for ${brand.name} products. What do you have available?`}
            linksTitle="Brands in the online shop now"
            links={stocked.map((b) => ({ href: `/brands/${b.slug}`, label: b.name, count: b.productCount }))}
          />
        ) : (
          <CatalogueEmpty
            whatsappNumber={settings.whatsappNumber}
            message={`Hi Onespot Automotive, I'm looking for ${brand.name} products. What do you have available?`}
          />
        )}
        <div className="mt-12">
          <ArrowLink href="/brands">All brands</ArrowLink>
        </div>
      </Section>
      <CompareBar />
    </>
  );
}