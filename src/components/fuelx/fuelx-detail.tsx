import { FileText } from "lucide-react";
import { SpecList } from "@/components/ecu/spec-list";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { ElectricalWarning } from "@/components/product-detail/electrical-warning";
import { ProductPurchase } from "@/components/product-detail/product-purchase";
import { ArrowLink } from "@/components/shared/arrow-link";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { fuelxHref } from "@/lib/ecu/compat";
import { FUELX, LINES, RACE_DYNAMICS } from "@/lib/ecu/families";
import { formatDate, formatINR } from "@/lib/format";
import { PRICE_ON_REQUEST } from "@/lib/powertronic/constants";
import type { FuelxListingDetail } from "@/services/fuelx";
import type { ProductCardDTO, ProductDetailDTO } from "@/types";
import { FuelxSelector } from "./fuelx-selector";
import { entryMessage } from "./message";
import { StateBadge } from "./state-badge";

/** /products/[slug] for a motorcycle-specific FuelX listing. */
export function FuelxDetail({
  product,
  card,
  detail,
  url,
  whatsappNumber,
}: {
  product: ProductDetailDTO;
  card: ProductCardDTO;
  detail: FuelxListingDetail;
  url: string;
  whatsappNumber: string | null;
}) {
  const { entry: e, manuals, siblings } = detail;
  // same rule as PowerTRONIC: with an approved price it can be ordered, from stock or supplied to order (lib/supply)
  const buyable = e.listing.price !== null && (card.stock > 0 || card.toOrder === true);
  const motorcycle = `${e.maker.name} ${e.model}${e.configuration ? `, ${e.configuration}` : ""} (${e.yearLabel})`;
  const facts = [
    { label: "Product", value: LINES[e.line].name },
    { label: "Motorcycle", value: `${e.maker.name} ${e.model}` },
    ...(e.configuration ? [{ label: "Motorcycle configuration", value: e.configuration }] : []),
    { label: "Model years", value: e.yearLabel },
    ...(detail.lastVerifiedAt ? [{ label: "Last verified", value: formatDate(detail.lastVerifiedAt) }] : []),
  ];
  const strip = ({ image: _image, ...rest }: FuelxListingDetail["entry"]) => {
    void _image;
    return rest;
  };

  return (
    <>
      <div className="container-x pb-16 pt-6 sm:pb-24 sm:pt-10">
        <Breadcrumbs
          className="mb-6 sm:mb-8"
          items={[
            { label: "Brands", href: "/brands" },
            { label: RACE_DYNAMICS.brandName, href: `/brands/${RACE_DYNAMICS.brandSlug}` },
            { label: FUELX.name, href: FUELX.listPath },
            { label: product.name },
          ]}
        />
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
            <ProductGallery images={product.images} name={product.name} fit="contain" />
          </div>
          <div className="min-w-0">
            <p className="type-small text-text-muted">{RACE_DYNAMICS.brandName}</p>
            <h1 className="display type-h2 mt-2">{product.name}</h1>
            <StateBadge state={e.state} className="mt-4" />
            <SpecList rows={facts} className="mt-6" />
            {buyable ? (
              <ProductPurchase product={card} variants={product.variants} options={product.options} initialVariantId={null} url={url} whatsappNumber={whatsappNumber} confirmMotorcycle={motorcycle}>
                <p className="type-body mt-6 max-w-xl text-text-muted">{product.shortDescription}</p>
                <ElectricalWarning motorcycle={motorcycle} />
              </ProductPurchase>
            ) : (
              <div className="mt-8">
                <p className="type-label text-text-muted">Onespot price</p>
                <p className="mt-1.5 font-heading text-3xl font-semibold tabular-nums tracking-tight">{e.listing.price !== null ? formatINR(e.listing.price) : PRICE_ON_REQUEST}</p>
                <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-text-muted">
                  Supplied to order. Message us to confirm the right kit for your motorcycle, availability and installation before you pay.
                </p>
                <div className="mt-6">
                  <WhatsAppButton whatsappNumber={whatsappNumber} variant="brand" label="Enquire on WhatsApp" message={entryMessage(e)} />
                </div>
                <ElectricalWarning motorcycle={motorcycle} />
              </div>
            )}
            <div className="type-body mt-8 max-w-xl space-y-4 text-text-muted">
              {product.description
                .split(/\n\n+/)
                .filter((p) => p.trim())
                .map((p) => (
                  <p key={p}>{p}</p>
                ))}
            </div>
          </div>
        </div>

        {(product.specs.length > 0 || manuals.length > 0) && (
          <div className="mt-16 grid gap-x-16 gap-y-12 border-t border-line pt-12 sm:mt-20 sm:pt-16 lg:grid-cols-2">
            {product.specs.length > 0 && (
              <section aria-labelledby="fxd-specs">
                <h2 id="fxd-specs" className="type-h3">
                  Specifications
                </h2>
                <SpecList rows={product.specs} className="mt-6" />
              </section>
            )}
            {manuals.length > 0 && (
              <section aria-labelledby="fxd-manuals">
                <h2 id="fxd-manuals" className="type-h3">
                  Installation manuals
                </h2>
                <ul className="mt-6 space-y-3">
                  {manuals.map((m) => (
                    <li key={m.url}>
                      <a href={m.url} target="_blank" rel="noopener noreferrer" className="card-surface card-link flex items-start gap-4 p-4 text-[0.9375rem] sm:p-5">
                        <FileText className="mt-0.5 size-5 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          {m.title}
                          <span className="mt-1 block text-[0.8125rem] text-text-muted">
                            PDF on the Race Dynamics website{m.yearsText ? ` · years printed: ${m.yearsText}` : ""}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>

      <section aria-labelledby="fxd-check" className="border-t border-line bg-ink-2">
        <div className="container-x section-y-sm">
          <h2 id="fxd-check" className="display type-h2">
            Check your {e.maker.name} {e.model}
          </h2>
          <div className="mt-8">
            <FuelxSelector entries={[strip(e), ...siblings.map(strip)]} whatsappNumber={whatsappNumber} initial={{ make: e.maker.slug, model: e.modelKey }} />
          </div>
          <ArrowLink href={`${fuelxHref()}#check`} className="mt-4">
            Check another motorcycle
          </ArrowLink>
        </div>
      </section>
    </>
  );
}