import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MessageCircle, ShieldCheck, Wrench } from "lucide-react";
import { CompareBar } from "@/components/compare/compare-bar";
import { FitBanner } from "@/components/bike/fit-banner";
import { EnquiryForm } from "@/components/contact/enquiry-form";
import { ElectricalWarning } from "@/components/product-detail/electrical-warning";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { isElectricalProduct } from "@/lib/policy/fitment";
import { ProductPurchase } from "@/components/product-detail/product-purchase";
import { ProductSections } from "@/components/product-detail/product-sections";
import { RelatedProducts, RelatedSkeleton } from "@/components/product-detail/related-products";
import { StickyColumn } from "@/components/product-detail/sticky-column";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { RatingStars } from "@/components/shared/rating-stars";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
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

  // on phones the product's own bar with price and "Add to cart" uses the bottom of the screen
  const compareBar = <CompareBar className="max-lg:hidden" />;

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
        {compareBar}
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
        {compareBar}
      </>
    );
  }

  const highlights = [
    { Icon: Wrench, text: "Installation available on request" },
    { Icon: MessageCircle, text: "Fitment check via WhatsApp" },
    { Icon: ShieldCheck, text: settings.demoMode ? "Demo checkout — no payment taken" : "No online payment: we confirm your order first" },
  ];

  return (
    <>
      {ldScript}
      <div className="container-x pb-6 pt-6 sm:pb-10 sm:pt-8">
        <Breadcrumbs
          items={[
            { label: "Shop", href: "/shop" },
            ...(product.category.parent ? [{ label: product.category.parent.name, href: `/categories/${product.category.parent.slug}` }] : []),
            { label: product.category.name, href: `/categories/${product.category.slug}` },
            { label: product.name },
          ]}
          className="mb-6 sm:mb-8"
        />

        {/* Phones: gallery, purchase, details. From lg the purchase column stays beside the gallery and the details. */}
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-y-12 xl:gap-x-16">
          <div className="min-w-0">
            <ProductGallery images={product.images} name={product.name} discount={pct} />
          </div>

          <StickyColumn className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {product.brand ? (
              <Link href={`/brands/${product.brand.slug}`} className="inline-block text-[0.9375rem] font-medium text-brand underline-offset-4 hover:underline max-lg:-my-2.5 max-lg:py-2.5">
                {product.brand.name}
              </Link>
            ) : (
              <p className="text-[0.9375rem] font-medium text-brand">{product.category.name}</p>
            )}
            {/* Sentence case: product names carry model codes and finishes that are hard to read in capitals */}
            <h1 className="mt-2 text-balance break-words font-heading text-[1.75rem] font-semibold leading-[1.12] tracking-tight sm:text-4xl xl:text-[2.625rem]">
              {product.name}
            </h1>
            {product.rating && product.rating.count > 0 && (
              <a href="#reviews" className="mt-3 inline-block">
                <RatingStars value={product.rating.average} count={product.rating.count} size={15} />
              </a>
            )}

            <ProductPurchase
              product={card}
              variants={product.variants}
              options={product.options}
              initialVariantId={initialVariantId}
              url={url}
              whatsappNumber={settings.whatsappNumber}
            >
              <p className="mt-6 max-w-xl text-base leading-relaxed text-white/80">{product.shortDescription}</p>
              <FitBanner fitment={product.fitment} />
              {isElectricalProduct({ sku: product.sku, categorySlug: product.category.slug, parentCategorySlug: product.category.parent?.slug }) && <ElectricalWarning />}
            </ProductPurchase>

            <ul className="mt-7 space-y-2.5 border-t border-line pt-6 text-sm text-text-muted">
              {highlights.map(({ Icon, text }) => (
                <li key={text} className="flex items-start gap-3">
                  <Icon className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </StickyColumn>

          <div className="min-w-0 lg:col-start-1">
            <ProductSections product={product} brands={bikeBrands} settings={settings} />
          </div>
        </div>
      </div>

      <Section tone="ink-2" divided aria-labelledby="enquiry-title" containerClassName="grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <Reveal>
          <p className="eyebrow mb-4">Product enquiry</p>
          <h2 id="enquiry-title" className="display type-h2">
            Ask about this part
          </h2>
          <p className="type-body mt-5 max-w-md text-text-muted">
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
      </Section>

      <Suspense fallback={<RelatedSkeleton />}>
        <RelatedProducts product={product} />
      </Suspense>
      {compareBar}
    </>
  );
}