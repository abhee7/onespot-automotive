import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MessageCircle, ShieldCheck, Wrench } from "lucide-react";
import { FitBanner } from "@/components/bike/fit-banner";
import { EnquiryForm } from "@/components/contact/enquiry-form";
import { ElectricalWarning } from "@/components/product-detail/electrical-warning";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { isElectricalProduct } from "@/lib/policy/fitment";
import { ProductPurchase } from "@/components/product-detail/product-purchase";
import { ProductSections } from "@/components/product-detail/product-sections";
import { RelatedProducts, RelatedSkeleton } from "@/components/product-detail/related-products";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { RatingStars } from "@/components/shared/rating-stars";
import { Reveal } from "@/components/shared/reveal";
import { discountPercent, imageUrl, stockState } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";
import { FuelxDetail } from "@/components/fuelx/fuelx-detail";
import { PowertronicListingDetailView } from "@/components/powertronic/listing-detail";
import { getBikeBrands, getProductBySlug } from "@/services/catalog";
import { getFuelxListingDetail } from "@/services/fuelx";
import { getPowertronicListingDetail } from "@/services/powertronic";
import type { ProductCardDTO } from "@/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Product not found" };
  const powertronic = await getPowertronicListingDetail(product.id);
  const first = (powertronic ? powertronic.gallery : product.images)[0];
  const image = first ? imageUrl(first.url, 1200) : undefined;
  return {
    title: product.name,
    description: product.shortDescription,
    openGraph: {
      title: product.name,
      description: product.shortDescription,
      url: absoluteUrl(`/products/${product.slug}`),
      images: image ? [{ url: image, alt: first?.alt || product.name }] : undefined,
    },
    twitter: { card: "summary_large_image", title: product.name, description: product.shortDescription, images: image ? [image] : undefined },
  };
}

export default async function ProductPage({ params, searchParams }: PageProps<"/products/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [settings, bikeBrands, powertronic, fuelx] = await Promise.all([
    getStoreSettings(),
    getBikeBrands(),
    getPowertronicListingDetail(product.id),
    getFuelxListingDetail(product.id),
  ]);

  const url = absoluteUrl(`/products/${product.slug}`);
  const pct = discountPercent(product.price, product.compareAtPrice);
  const state = stockState(product.stock, product.lowStockThreshold);
  const variantParam = typeof sp.variant === "string" ? sp.variant : null;
  const initialVariantId = product.variants.some((v) => v.id === variantParam) ? variantParam : null;
  const prices = product.variants.map((v) => v.price);
  // PowerTRONIC listings may show the family's generation photos; the cart/wishlist thumbnail follows the gallery
  const gallery = powertronic ? powertronic.gallery : product.images;

  const card: ProductCardDTO = {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    stock: product.stock,
    lowStockThreshold: product.lowStockThreshold,
    isFeatured: product.isFeatured,
    isSample: product.isSample,
    image: powertronic ? (gallery[0] ?? null) : product.image,
    hoverImage: powertronic ? (gallery[1] ?? null) : product.hoverImage,
    category: { name: product.category.name, slug: product.category.slug },
    brand: product.brand,
    rating: product.rating,
    variantCount: product.variantCount,
    priceFrom: product.priceFrom,
    variantId: product.variantId,
    variantTitle: product.variantTitle,
    toOrder: product.toOrder,
  };
  const availability = `https://schema.org/${product.toOrder ? "BackOrder" : state === "out-of-stock" ? "OutOfStock" : "InStock"}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription,
    sku: product.sku,
    image: gallery.map((i) => imageUrl(i.url, 1200)),
    brand: product.brand ? { "@type": "Brand", name: product.brand.name } : undefined,
    category: product.category.parent ? `${product.category.parent.name} > ${product.category.name}` : product.category.name,
    offers:
      product.variants.length > 1
        ? {
            "@type": "AggregateOffer",
            url,
            priceCurrency: "INR",
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: product.variants.length,
            availability,
          }
        : {
            "@type": "Offer",
            url,
            priceCurrency: "INR",
            price: product.price,
            availability,
            itemCondition: "https://schema.org/NewCondition",
          },
  };

  const ldScript = (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
  );

  if (powertronic) {
    return (
      <>
        {ldScript}
        <PowertronicListingDetailView
          product={product}
          card={card}
          detail={powertronic}
          url={url}
          initialVariantId={initialVariantId}
          whatsappNumber={settings.whatsappNumber}
        />
        <Suspense fallback={<RelatedSkeleton />}>
          <RelatedProducts product={product} />
        </Suspense>
      </>
    );
  }

  if (fuelx) {
    return (
      <>
        {ldScript}
        <FuelxDetail product={product} card={card} detail={fuelx} url={url} whatsappNumber={settings.whatsappNumber} />
        <Suspense fallback={<RelatedSkeleton />}>
          <RelatedProducts product={product} />
        </Suspense>
      </>
    );
  }

  return (
    <div className="pt-16 sm:pt-24">
      {ldScript}
      <div className="container-x pb-20 pt-8 sm:pb-28">
        <Breadcrumbs
          items={[
            { label: "Shop", href: "/shop" },
            ...(product.category.parent ? [{ label: product.category.parent.name, href: `/categories/${product.category.parent.slug}` }] : []),
            { label: product.category.name, href: `/categories/${product.category.slug}` },
            { label: product.name },
          ]}
          className="mb-8"
        />

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
            <ProductGallery images={product.images} name={product.name} discount={pct} />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-heading text-[11px] font-medium uppercase tracking-[0.18em] text-brand">
                {product.brand ? `${product.brand.name}` : product.category.name}
              </p>
            </div>
            <h1 className="display mt-4 text-4xl sm:text-5xl">{product.name}</h1>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
              {product.rating && product.rating.count > 0 ? (
                <RatingStars value={product.rating.average} count={product.rating.count} size={15} />
              ) : (
                <span className="text-xs text-text-muted">No reviews yet</span>
              )}
            </div>

            <ProductPurchase
              product={card}
              variants={product.variants}
              options={product.options}
              initialVariantId={initialVariantId}
              url={url}
              whatsappNumber={settings.whatsappNumber}
            >
              <p className="mt-6 max-w-xl text-base leading-relaxed text-text-muted">{product.shortDescription}</p>
              <FitBanner fitment={product.fitment} />
              {isElectricalProduct({ sku: product.sku, categorySlug: product.category.slug, parentCategorySlug: product.category.parent?.slug }) && <ElectricalWarning />}
            </ProductPurchase>

            <ul className="mt-8 grid gap-4 border-t border-line pt-6 text-xs text-text-muted sm:grid-cols-3">
              <li className="flex items-start gap-2.5">
                <Wrench className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                Installation available on request
              </li>
              <li className="flex items-start gap-2.5">
                <MessageCircle className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                Fitment check via WhatsApp
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                {settings.demoMode ? "Demo checkout — no payment taken" : "No online payment: we confirm your order first"}
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-20 sm:mt-28">
          <ProductSections product={product} brands={bikeBrands} whatsappNumber={settings.whatsappNumber} />
        </div>
      </div>

      <section aria-label="Product enquiry" className="border-t border-line bg-surface/40 py-20 sm:py-24">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.2fr]">
          <Reveal>
            <p className="eyebrow mb-4">Product enquiry</p>
            <h2 className="display text-4xl sm:text-5xl">Ask about this part</h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-text-muted">
              Unsure about fitment, installation or availability? Send us your bike details and we will get back to you.
            </p>
          </Reveal>
          <EnquiryForm
            type="PRODUCT"
            idPrefix="pe"
            productId={product.id}
            defaultSubject={`Enquiry: ${product.name}`}
            defaultMessage={`Hi, I'd like to know more about ${product.name} (${product.sku}).`}
            submitLabel="Send enquiry"
            successTitle="Enquiry sent"
            messageLabel="Your question"
          />
        </div>
      </section>

      <Suspense fallback={<RelatedSkeleton />}>
        <RelatedProducts product={product} />
      </Suspense>
    </div>
  );
}
