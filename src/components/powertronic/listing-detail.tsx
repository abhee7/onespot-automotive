import Link from "next/link";
import { Wrench } from "lucide-react";
import { SpecList } from "@/components/ecu/spec-list";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { ElectricalWarning } from "@/components/product-detail/electrical-warning";
import { ProductPurchase } from "@/components/product-detail/product-purchase";
import { ArrowLink } from "@/components/shared/arrow-link";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { POWERTRONIC_CONTENT as C } from "@/content/powertronic";
import { GENERATION_TBC, MRP_LABEL, POWERTRONIC, PRICE_ON_REQUEST, generationLabel, generationNeutralSpecs } from "@/lib/powertronic/constants";
import { formatDate, formatINR } from "@/lib/format";
import type { PowertronicListingDetail } from "@/services/powertronic";
import type { ProductCardDTO, ProductDetailDTO } from "@/types";
import { collectionHref } from "./collection";
import { GenerationBadge } from "./generation-badge";
import { InstallationEnquiryForm } from "./installation-enquiry-form";
import { ENQUIRY_ID, bikeLabel, listingWhatsAppMessage, selectorHref, UNKNOWN_YEAR } from "./shared";
import { StatusBadge } from "./status-badge";

type Props = {
  product: ProductDetailDTO;
  card: ProductCardDTO;
  detail: PowertronicListingDetail;
  url: string;
  initialVariantId: string | null;
  whatsappNumber: string | null;
};

/** /products/[slug] for a motorcycle-specific PowerTRONIC listing. */
export function PowertronicListingDetailView({ product, card, detail, url, initialVariantId, whatsappNumber }: Props) {
  const { record: r, manufacturer, model } = detail;
  // the page is only reached for public listings, but never offer a purchase without an approved price
  const purchasable = r.listing.price !== null;
  // Listings carry stock 0 and can be ordered anyway, supplied to order (lib/supply)
  const buyable = purchasable && (card.stock > 0 || card.toOrder === true);
  const motorcycle = `${manufacturer.name} ${model.name}`;
  const generation = r.generation ? generationLabel(r.generation) : GENERATION_TBC;
  const bike = bikeLabel({ maker: manufacturer.name, model: model.name, yearLabel: r.yearLabel, yearsSpecified: r.yearsSpecified, year: null });
  // spec rows naming a generation are dropped; the verified generation row below replaces them
  const officialSpecs = generationNeutralSpecs(C.specifications);
  const productSpecs = generationNeutralSpecs(product.specs);
  const paragraphs = product.description
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const facts: { label: string; value: string }[] = [
    { label: "Brand", value: POWERTRONIC.brandName },
    { label: "Motorcycle", value: motorcycle },
    { label: "Supported model years", value: r.yearsSpecified ? r.yearLabel : "Not specified" },
    { label: "ECU generation", value: generation },
    { label: "Compatibility", value: r.view.label },
    ...(r.mrp ? [{ label: MRP_LABEL, value: formatINR(r.mrp) }] : []),
    ...(r.view.confirmed && r.lastVerifiedAt ? [{ label: "Last verified", value: formatDate(r.lastVerifiedAt) }] : []),
  ];

  return (
    <>
      <div className="container-x pb-16 pt-6 sm:pb-24 sm:pt-10">
        <Breadcrumbs
          className="mb-6 sm:mb-8"
          items={[
            { label: "Brands", href: "/brands" },
            { label: POWERTRONIC.brandName, href: `/brands/${POWERTRONIC.brandSlug}` },
            { label: POWERTRONIC.productName, href: POWERTRONIC.listPath },
            { label: product.name },
          ]}
        />

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
            <ProductGallery images={detail.gallery} name={product.name} fit="contain" />
            {detail.gallerySource === "family" && r.generation && (
              <p className="type-small mt-4 text-text-muted">Photos show the {generationLabel(r.generation)} unit; the harness is specific to your motorcycle.</p>
            )}
          </div>

          <div className="min-w-0">
            <p className="type-small text-text-muted">{POWERTRONIC.brandName}</p>
            <h1 className="display type-h2 mt-2">{product.name}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusBadge view={r.view} />
              <GenerationBadge generation={r.generation} />
            </div>
            <p className="mt-4 max-w-xl text-[0.9375rem] leading-relaxed text-text-muted">{r.view.explanation}</p>

            <SpecList rows={facts} className="mt-6" />

            {buyable ? (
              <ProductPurchase
                product={card}
                variants={product.variants}
                options={product.options}
                initialVariantId={initialVariantId}
                url={url}
                whatsappNumber={whatsappNumber}
                confirmMotorcycle={r.yearsSpecified ? `${motorcycle} (${r.yearLabel})` : motorcycle}
              >
                <p className="type-body mt-6 max-w-xl text-text-muted">{product.shortDescription}</p>
                <ElectricalWarning motorcycle={r.yearsSpecified ? `${motorcycle} (${r.yearLabel})` : motorcycle} />
              </ProductPurchase>
            ) : (
              <div className="mt-8">
                <p className="type-label text-text-muted">Onespot price</p>
                <p className="mt-1.5 font-heading text-3xl font-semibold tabular-nums tracking-tight">
                  {purchasable && r.listing.price !== null ? formatINR(r.listing.price) : PRICE_ON_REQUEST}
                </p>
                {purchasable && (
                  <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-text-muted">
                    Supplied to order. Message us to confirm the right kit for your motorcycle, availability and installation before you pay.
                  </p>
                )}
                <div className="mt-6">
                  <WhatsAppButton
                    whatsappNumber={whatsappNumber}
                    variant="brand"
                    label="Enquire on WhatsApp"
                    message={listingWhatsAppMessage({
                      listingName: product.name,
                      maker: manufacturer.name,
                      model: model.name,
                      yearLabel: r.yearLabel,
                      yearsSpecified: r.yearsSpecified,
                      generation: r.generation ? generation : null,
                    })}
                  />
                </div>
                <ElectricalWarning motorcycle={r.yearsSpecified ? `${motorcycle} (${r.yearLabel})` : motorcycle} />
              </div>
            )}

            <div className="mt-6 grid max-w-xl gap-3 sm:grid-cols-2">
              <Button asChild variant="surface" size="lg">
                <a href={`#${ENQUIRY_ID}`}>
                  <Wrench data-icon="inline-start" /> Installation enquiry
                </a>
              </Button>
              <Button asChild variant="surface" size="lg">
                <Link href={selectorHref(manufacturer.slug, model.key, r.yearsSpecified ? r.years[r.years.length - 1] : UNKNOWN_YEAR)}>Check another year</Link>
              </Button>
            </div>
            <p className="type-small mt-5 max-w-xl text-text-muted">Fitting available at our Pune workshop. We confirm your exact bike before installation.</p>
          </div>
        </div>

        {/* Description + specifications */}
        <div className="mt-16 grid gap-x-16 gap-y-12 border-t border-line pt-12 sm:mt-20 sm:pt-16 lg:grid-cols-2">
          <section aria-labelledby="ptl-about-title">
            <h2 id="ptl-about-title" className="type-h3">
              About this listing
            </h2>
            <div className="type-body mt-5 max-w-xl space-y-4 text-text-muted">
              {paragraphs.length ? paragraphs.map((p, i) => <p key={i}>{p}</p>) : C.overview.map((p, i) => <p key={i}>{p}</p>)}
            </div>
            {product.features.length > 0 && (
              <ul className="mt-6 max-w-xl list-disc space-y-2 pl-5 text-[0.9375rem] leading-relaxed text-text-muted marker:text-brand">
                {product.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
            <ArrowLink href={collectionHref({ make: manufacturer.slug, model: model.key })} className="mt-6">
              All {model.name} listings
            </ArrowLink>
          </section>

          <section aria-labelledby="ptl-specs-title">
            <h2 id="ptl-specs-title" className="type-h3">
              Specifications
            </h2>
            <SpecList rows={[{ label: "ECU generation", value: generation }, ...productSpecs, ...officialSpecs]} className="mt-6" />
            <p className="type-small mt-4 text-text-muted">General PowerTRONIC specifications as published by Race Dynamics.</p>
          </section>
        </div>
      </div>

      {/* Installation enquiry */}
      <section id={ENQUIRY_ID} aria-labelledby="ptl-install-title" className="section-y scroll-mt-16 border-t border-line bg-ink-2">
        <div className="container-x grid grid-cols-1 gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div>
            <SectionHeading
              eyebrow="Installation"
              title={C.installation.heading}
              id="ptl-install-title"
              description="Tell us your motorcycle's year and any modifications. We confirm the exact PowerTRONIC fitment and quote before any work starts."
            />
            <div className="mt-8">
              <WhatsAppButton
                whatsappNumber={whatsappNumber}
                variant="outline-light"
                label="Message us on WhatsApp"
                productId={product.id}
                message={listingWhatsAppMessage({
                  listingName: product.name,
                  maker: manufacturer.name,
                  model: model.name,
                  yearLabel: r.yearLabel,
                  yearsSpecified: r.yearsSpecified,
                  generation: r.generation ? generation : null,
                })}
              />
            </div>
          </div>
          <InstallationEnquiryForm initialBike={bike} />
        </div>
      </section>
    </>
  );
}
