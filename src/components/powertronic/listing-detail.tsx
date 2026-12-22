import Link from "next/link";
import { ArrowRight, ExternalLink, MessageCircle, Wrench } from "lucide-react";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { ElectricalWarning } from "@/components/product-detail/electrical-warning";
import { ProductPurchase } from "@/components/product-detail/product-purchase";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { Reveal } from "@/components/shared/reveal";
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
  ];

  return (
    <div className="pt-16 sm:pt-24">
      <div className="container-x pb-20 pt-8 sm:pb-28">
        <Breadcrumbs
          className="mb-8"
          items={[
            { label: "Brands", href: "/brands" },
            { label: POWERTRONIC.brandName, href: `/brands/${POWERTRONIC.brandSlug}` },
            { label: POWERTRONIC.productName, href: POWERTRONIC.listPath },
            { label: product.name },
          ]}
        />

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
            <ProductGallery images={detail.gallery} name={product.name} fit="contain" />
            {detail.gallerySource === "family" && r.generation && (
              <p className="mt-3 text-xs text-text-muted">Photos show the {generationLabel(r.generation)} unit; the harness is specific to your motorcycle.</p>
            )}
          </div>

          <div className="min-w-0">
            <p className="font-heading text-[11px] font-medium uppercase tracking-[0.18em] text-brand">{POWERTRONIC.brandName}</p>
            <h1 className="display mt-4 text-3xl sm:text-5xl">{product.name}</h1>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <StatusBadge view={r.view} />
              <GenerationBadge generation={r.generation} />
            </div>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-text-muted">{r.view.explanation}</p>

            <dl className="mt-6 grid gap-px overflow-hidden rounded-sm border border-line bg-line text-sm sm:grid-cols-2">
              {facts.map((f) => (
                <div key={f.label} className="bg-surface px-4 py-3">
                  <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">{f.label}</dt>
                  <dd className="mt-1 font-medium tabular-nums">{f.value}</dd>
                </div>
              ))}
              {r.view.confirmed && r.lastVerifiedAt && (
                <div className="bg-surface px-4 py-3">
                  <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">Last verified</dt>
                  <dd className="mt-1 font-medium">{formatDate(r.lastVerifiedAt)}</dd>
                </div>
              )}
            </dl>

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
                <p className="mt-6 max-w-xl text-base leading-relaxed text-text-muted">{product.shortDescription}</p>
                <ElectricalWarning motorcycle={r.yearsSpecified ? `${motorcycle} (${r.yearLabel})` : motorcycle} />
              </ProductPurchase>
            ) : (
              <div className="mt-7 border-y border-line py-6">
                <p className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Onespot price</p>
                <p className="mt-2 font-heading text-2xl font-bold uppercase tracking-tight">
                  {purchasable && r.listing.price !== null ? formatINR(r.listing.price) : PRICE_ON_REQUEST}
                </p>
                {purchasable && (
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-muted">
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

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Button asChild variant="outline" size="lg" className="w-full rounded-md border-line">
                <a href={`#${ENQUIRY_ID}`}>
                  <Wrench data-icon="inline-start" /> Installation enquiry
                </a>
              </Button>
              <Button asChild variant="outline" size="lg" className="w-full rounded-md border-line">
                <Link href={selectorHref(manufacturer.slug, model.key, r.yearsSpecified ? r.years[r.years.length - 1] : UNKNOWN_YEAR)}>
                  Check another year
                </Link>
              </Button>
            </div>

            <ul className="mt-8 grid gap-4 border-t border-line pt-6 text-xs text-text-muted sm:grid-cols-2">
              <li className="flex items-start gap-2.5">
                <Wrench className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                Fitting available at our Pune workshop
              </li>
              <li className="flex items-start gap-2.5">
                <MessageCircle className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                We confirm your exact bike before installation
              </li>
            </ul>
          </div>
        </div>

        {/* Description + specifications */}
        <div className="mt-20 grid gap-12 sm:mt-28 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <section aria-labelledby="ptl-about-title">
            <h2 id="ptl-about-title" className="display text-3xl sm:text-4xl">
              About this listing
            </h2>
            <div className="mt-6 space-y-4 text-base leading-relaxed text-text-muted">
              {paragraphs.length ? paragraphs.map((p, i) => <p key={i}>{p}</p>) : C.overview.map((p, i) => <p key={i}>{p}</p>)}
            </div>
            {product.features.length > 0 && (
              <ul className="mt-6 space-y-2 text-sm text-text-muted">
                {product.features.map((f) => (
                  <li key={f} className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 block h-[2px] w-3 shrink-0 bg-brand" />
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={collectionHref({ make: manufacturer.slug, model: model.key })}
              className="mt-8 inline-flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.16em] text-text-muted hover:text-white"
            >
              All {model.name} listings <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </section>

          <section aria-labelledby="ptl-specs-title">
            <h2 id="ptl-specs-title" className="display text-3xl sm:text-4xl">
              Specifications
            </h2>
            <dl className="mt-6 divide-y divide-line border-y border-line">
              {[{ label: "ECU generation", value: generation }, ...productSpecs].map((s, i) => (
                <div key={`p-${i}`} className="grid gap-1 py-4 sm:grid-cols-[1fr_1.6fr] sm:gap-6">
                  <dt className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">{s.label}</dt>
                  <dd className="text-sm">{s.value}</dd>
                </div>
              ))}
              {officialSpecs.map((s) => (
                <div key={`o-${s.label}`} className="grid gap-1 py-4 sm:grid-cols-[1fr_1.6fr] sm:gap-6">
                  <dt className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">{s.label}</dt>
                  <dd className="text-sm">
                    {s.value}{" "}
                    <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center text-text-muted hover:text-white">
                      <ExternalLink className="size-3" aria-hidden="true" />
                      <span className="sr-only">Source: Race Dynamics (opens in a new tab)</span>
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs text-text-muted">General PowerTRONIC specifications as published by Race Dynamics.</p>
          </section>
        </div>
      </div>

      {/* Installation enquiry */}
      <section id={ENQUIRY_ID} aria-labelledby="ptl-install-title" className="scroll-mt-20 border-t border-line bg-surface/40 py-20 sm:py-24">
        <div className="container-x grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
          <Reveal>
            <p className="eyebrow mb-4">Installation</p>
            <h2 id="ptl-install-title" className="display text-4xl sm:text-5xl">
              {C.installation.heading}
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-text-muted">
              Tell us your motorcycle&apos;s year and any modifications. We confirm the exact PowerTRONIC fitment and quote before any
              work starts.
            </p>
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
          </Reveal>
          <Reveal delay={0.05}>
            <InstallationEnquiryForm initialBike={bike} />
          </Reveal>
        </div>
      </section>
    </div>
  );
}
