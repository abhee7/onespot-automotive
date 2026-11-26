import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, PackageSearch } from "lucide-react";
import { ProductGrid } from "@/components/products/product-grid";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { DemoBadge } from "@/components/shared/demo-badge";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { getStoreSettings } from "@/lib/settings";
import { getBrandBySlug, getProducts } from "@/services/catalog";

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

export default async function BrandPage({ params }: PageProps<"/brands/[slug]">) {
  const { slug } = await params;
  const brand = await getBrandBySlug(slug);
  if (!brand) notFound();

  const [result, settings] = await Promise.all([
    getProducts({ brand: [brand.slug], perPage: 48, sort: "featured" }),
    getStoreSettings(),
  ]);

  return (
    <>
      <section className="border-b border-line pt-16 sm:pt-24">
        <div className="container-x pb-12 pt-8 sm:pb-16">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Brands", href: "/brands" }, { label: brand.name }]} />
          <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-center">
            {brand.logoUrl ? (
              <div className="relative flex h-32 w-full max-w-xs shrink-0 items-center justify-center rounded-md bg-white sm:h-36">
                <div className="relative h-[60%] w-[75%]">
                  <Image src={brand.logoUrl} alt={`${brand.name} logo`} fill priority sizes="320px" className="object-contain" />
                </div>
              </div>
            ) : null}
            <div>
              <p className="eyebrow">{brand.isSample ? "Demo brand" : "Brand we deal in"}</p>
              <h1 className="display mt-4 text-4xl sm:text-6xl">{brand.name}</h1>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-muted">
                {brand.country ? <span>{brand.country}</span> : null}
                <span>
                  {result.total} {result.total === 1 ? "product" : "products"} in store
                </span>
                {brand.website ? (
                  <a
                    href={brand.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-white"
                  >
                    Official website <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                ) : null}
                {brand.isSample ? <DemoBadge label="Fictional sample brand" /> : null}
              </div>
              {brand.description ? <p className="mt-5 max-w-2xl leading-relaxed text-text-muted">{brand.description}</p> : null}
            </div>
          </div>
        </div>
      </section>

      <section aria-label={`${brand.name} products`} className="container-x py-12 sm:py-16">
        {result.total > 0 ? (
          <ProductGrid products={result.items} />
        ) : (
          <div className="mx-auto flex max-w-xl flex-col items-center py-10 text-center">
            <PackageSearch className="size-10 text-brand" aria-hidden="true" />
            <h2 className="display mt-6 text-3xl sm:text-4xl">{brand.name} products coming soon</h2>
            <p className="mt-4 text-text-muted">
              We&apos;re adding {brand.name} to the online catalogue. Ask us on WhatsApp for current availability, sizes and
              prices — or browse the rest of the shop.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <WhatsAppButton
                message={`Hi Onespot Automotive, I'm looking for ${brand.name} products. What do you have available?`}
                label={`Ask about ${brand.name}`}
                whatsappNumber={settings.whatsappNumber}
                variant="brand"
                size="lg"
              />
              <Button asChild variant="outline-light" size="lg">
                <Link href="/shop">Browse the shop</Link>
              </Button>
            </div>
          </div>
        )}
        <div className="mt-14">
          <Link
            href="/brands"
            className="inline-flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.18em] text-text-muted hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> All brands
          </Link>
        </div>
      </section>
    </>
  );
}
