import Link from "next/link";
import { FileText } from "lucide-react";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { ElectricalWarning } from "@/components/product-detail/electrical-warning";
import { ProductPurchase } from "@/components/product-detail/product-purchase";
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

const dt = "font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted";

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
    <div className="pt-16 sm:pt-24">
      <div className="container-x pb-20 pt-8 sm:pb-28">
        <Breadcrumbs
          className="mb-8"
          items={[
            { label: "Brands", href: "/brands" },
            { label: RACE_DYNAMICS.brandName, href: `/brands/${RACE_DYNAMICS.brandSlug}` },
            { label: FUELX.name, href: FUELX.listPath },
            { label: product.name },
          ]}
        />
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
            <ProductGallery images={product.images} name={product.name} fit="contain" />
          </div>
          <div className="min-w-0">
            <p className="font-heading text-[11px] font-medium uppercase tracking-[0.18em] text-brand">{RACE_DYNAMICS.brandName}</p>
            <h1 className="display mt-4 text-3xl sm:text-5xl">{product.name}</h1>
            <StateBadge state={e.state} className="mt-5" />
            <dl className="mt-6 grid gap-px overflow-hidden rounded-sm border border-line bg-line text-sm sm:grid-cols-2">
              {facts.map((f) => (
                <div key={f.label} className="bg-surface px-4 py-3">
                  <dt className={dt}>{f.label}</dt>
                  <dd className="mt-1 font-medium tabular-nums">{f.value}</dd>
                </div>
              ))}
            </dl>
            {buyable ? (
              <ProductPurchase product={card} variants={product.variants} options={product.options} initialVariantId={null} url={url} whatsappNumber={whatsappNumber} confirmMotorcycle={motorcycle}>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-text-muted">{product.shortDescription}</p>
                <ElectricalWarning motorcycle={motorcycle} />
              </ProductPurchase>
            ) : (
              <div className="mt-7 border-y border-line py-6">
                <p className={dt}>Onespot price</p>
                <p className="mt-2 font-heading text-2xl font-bold uppercase tracking-tight">{e.listing.price !== null ? formatINR(e.listing.price) : PRICE_ON_REQUEST}</p>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-muted">
                  Supplied to order. Message us to confirm the right kit for your motorcycle, availability and installation before you pay.
                </p>
                <div className="mt-6">
                  <WhatsAppButton whatsappNumber={whatsappNumber} variant="brand" label="Enquire on WhatsApp" message={entryMessage(e)} />
                </div>
                <ElectricalWarning motorcycle={motorcycle} />
              </div>
            )}
            <div className="mt-8 space-y-4 text-base leading-relaxed text-text-muted">
              {product.description
                .split(/\n\n+/)
                .filter((p) => p.trim())
                .map((p) => (
                  <p key={p}>{p}</p>
                ))}
            </div>
          </div>
        </div>

        <div className="mt-16 grid gap-10 lg:grid-cols-2 lg:gap-16">
          {product.specs.length > 0 && (
            <section aria-labelledby="fxd-specs">
              <h2 id="fxd-specs" className="display text-3xl">
                Specifications
              </h2>
              <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
                {product.specs.map((s) => (
                  <div key={s.label} className="grid grid-cols-2 gap-6 py-3">
                    <dt className="text-text-muted">{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {manuals.length > 0 && (
            <section aria-labelledby="fxd-manuals">
              <h2 id="fxd-manuals" className="display text-3xl">
                Installation manuals
              </h2>
              <ul className="mt-6 space-y-3">
                {manuals.map((m) => (
                  <li key={m.url}>
                    <a href={m.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 rounded-md border border-line bg-surface p-4 text-sm transition-colors hover:border-brand">
                      <FileText className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                      <span>
                        {m.title}
                        <span className="mt-1 block text-xs text-text-muted">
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

        <section aria-labelledby="fxd-check" className="mt-16">
          <h2 id="fxd-check" className="display text-3xl">
            Check your {e.maker.name} {e.model}
          </h2>
          <div className="mt-6">
            <FuelxSelector entries={[strip(e), ...siblings.map(strip)]} whatsappNumber={whatsappNumber} initial={{ make: e.maker.slug, model: e.modelKey }} />
          </div>
          <Link href={`${fuelxHref()}#check`} className="mt-5 inline-block text-sm text-text-muted underline underline-offset-4 hover:text-white">
            Check another motorcycle
          </Link>
        </section>
      </div>
    </div>
  );
}