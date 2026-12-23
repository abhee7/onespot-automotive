import Link from "next/link";
import { BadgeCheck, Check, ChevronDown, CircleDashed } from "lucide-react";
import { FitmentCheck } from "@/components/bike/fitment-check";
import { fitmentHref, fitmentYearsLabel } from "@/components/bike/fit";
import { ArrowLink } from "@/components/shared/arrow-link";
import { DemoBadge } from "@/components/shared/demo-badge";
import { RatingStars } from "@/components/shared/rating-stars";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { NO_RETURNS_PATH, shippingPolicy } from "@/content/policies";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO, FitmentDTO, ProductDetailDTO, StoreSettings } from "@/types";
import { FITMENT_UNVERIFIED, FITMENT_VERIFIED, NO_FITMENT } from "./fitment-wording";

/** Motorcycles shown before "Show all" on a product with a long list. */
const FITMENT_PREVIEW = 8;

function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28 border-t border-line py-10 sm:py-12">
      <h2 id={`${id}-title`} className="type-h3 sm:text-[1.625rem]">
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function FitmentRow({ f }: { f: FitmentDTO }) {
  const verified = f.verified === true;
  const Icon = verified ? BadgeCheck : CircleDashed;
  return (
    <li className="grid gap-x-6 gap-y-1.5 border-t border-line py-4 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <Link href={fitmentHref(f)} className="text-[0.9375rem] font-medium underline-offset-4 transition-colors hover:text-brand hover:underline">
          {f.model}
        </Link>
        <p className="mt-0.5 text-sm tabular-nums text-text-muted">{fitmentYearsLabel(f)}</p>
      </div>
      <div className="min-w-0 sm:text-right">
        <p className={cn("inline-flex items-start gap-1.5 text-sm font-medium", verified ? "text-success" : "text-warning")}>
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {verified ? FITMENT_VERIFIED : FITMENT_UNVERIFIED}
        </p>
        <p className="mt-0.5 text-[0.8125rem] text-text-muted">{f.source === "IMPORTED" ? "Imported" : "Manual"}</p>
      </div>
      {f.notes && <p className="text-sm leading-relaxed text-text-muted sm:col-span-2">{f.notes}</p>}
    </li>
  );
}

function FitmentByBrand({ rows }: { rows: FitmentDTO[] }) {
  const byBrand = new Map<string, FitmentDTO[]>();
  for (const f of rows) byBrand.set(f.brandName, [...(byBrand.get(f.brandName) ?? []), f]);
  return (
    <div className="space-y-6">
      {[...byBrand.entries()].map(([brand, list]) => (
        <div key={brand}>
          <h3 className="type-h4">{brand}</h3>
          <ul className="mt-3 rounded-card border border-line bg-surface px-4 sm:px-5">
            {list.map((f) => (
              <FitmentRow key={f.motorcycleSlug} f={f} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Everything below the gallery of a standard product page, as plain sections. Only what the product really has. */
export function ProductSections({ product, brands, settings }: { product: ProductDetailDTO; brands: BikeBrandDTO[]; settings: StoreSettings }) {
  const paragraphs = product.description
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  // the shop's own shipping text, so this page can never promise something else
  const shipping = shippingPolicy(settings).sections;
  const section = (heading: string) => shipping.find((s) => s.heading === heading);
  const installation = section("Installation")?.paragraphs ?? [];
  const delivery = ["Delivery charge", "Where we deliver", "When it arrives"].flatMap((h) => {
    const s = section(h);
    // the note about "Supplied to order" parts only matters for a product that is one
    return s?.paragraphs?.length ? [{ heading: h, text: product.toOrder ? s.paragraphs.join(" ") : s.paragraphs[0] }] : [];
  });

  return (
    <div>
      <Block id="description" title="Description">
        <div className="type-body max-w-2xl space-y-4 text-white/80">
          {paragraphs.length ? (
            paragraphs.map((p, i) => (
              <p key={i} className="whitespace-pre-line">
                {p}
              </p>
            ))
          ) : (
            <p>{product.shortDescription}</p>
          )}
        </div>
        {product.features.length > 0 && (
          <>
            <h3 className="type-h4 mt-8">Features</h3>
            <ul className="mt-4 grid gap-x-10 gap-y-3 sm:grid-cols-2">
              {product.features.map((f) => (
                <li key={f} className="flex items-start gap-3 text-[0.9375rem] leading-relaxed text-white/80">
                  <Check className="mt-1 size-4 shrink-0 text-brand" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
          </>
        )}
      </Block>

      {product.specs.length > 0 && (
        <Block id="specifications" title="Specifications">
          <dl className="overflow-hidden rounded-card border border-line">
            {product.specs.map((s, i) => (
              <div key={`${s.label}-${i}`} className="grid gap-x-6 gap-y-1 px-4 py-3.5 odd:bg-surface sm:grid-cols-[2fr_3fr] sm:px-5">
                <dt className="text-sm text-text-muted sm:leading-6">{s.label}</dt>
                <dd className="break-words text-[0.9375rem] leading-6">{s.value}</dd>
              </div>
            ))}
          </dl>
        </Block>
      )}

      <Block id="compatibility" title="Compatibility and fitment">
        <div className="space-y-8">
          {product.fitment.length === 0 ? (
            <div className="rounded-card border border-line bg-surface p-5 sm:p-6">
              <p className="text-[0.9375rem] leading-relaxed text-white/80">{NO_FITMENT}</p>
              <WhatsAppButton
                whatsappNumber={settings.whatsappNumber}
                productId={product.id}
                message={`Hi Onespot, will ${product.name} suit my bike? Please confirm fitment.`}
                label="Confirm fitment on WhatsApp"
                variant="surface"
                className="mt-5"
              />
            </div>
          ) : (
            <div>
              <FitmentByBrand rows={product.fitment.slice(0, FITMENT_PREVIEW)} />
              {product.fitment.length > FITMENT_PREVIEW && (
                <details className="group/fit mt-4">
                  <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-lg text-[0.9375rem] font-medium transition-colors hover:text-brand [&::-webkit-details-marker]:hidden">
                    Show {product.fitment.length - FITMENT_PREVIEW} more {product.fitment.length - FITMENT_PREVIEW === 1 ? "motorcycle" : "motorcycles"}
                    <ChevronDown className="size-4 transition-transform group-open/fit:rotate-180" aria-hidden="true" />
                  </summary>
                  <div className="mt-4">
                    <FitmentByBrand rows={product.fitment.slice(FITMENT_PREVIEW)} />
                  </div>
                </details>
              )}
            </div>
          )}
          <FitmentCheck
            fitment={product.fitment}
            brands={brands}
            productId={product.id}
            productName={product.name}
            whatsappNumber={settings.whatsappNumber}
          />
        </div>
      </Block>

      {installation.length > 0 && (
        <Block id="installation" title="Installation">
          <div className="type-body max-w-2xl space-y-4 text-white/80">
            {installation.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </Block>
      )}

      <Block id="shipping" title="Shipping and returns">
        <dl className="max-w-2xl space-y-5">
          {delivery.map((d) => (
            <div key={d.heading}>
              <dt className="text-[0.9375rem] font-medium">{d.heading}</dt>
              <dd className="mt-1 text-[0.9375rem] leading-relaxed text-text-muted">{d.text}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-1">
          <ArrowLink href="/shipping">Shipping details</ArrowLink>
          <ArrowLink href={NO_RETURNS_PATH}>No Returns or Exchanges policy</ArrowLink>
        </div>
      </Block>

      <Block id="reviews" title={product.reviews.length > 0 ? `Reviews (${product.reviews.length})` : "Reviews"}>
        {product.reviews.length === 0 ? (
          <p className="text-[0.9375rem] leading-relaxed text-text-muted">
            No reviews yet. Reviews will appear here once customers share their experience.
          </p>
        ) : (
          <ul className="space-y-4">
            {product.reviews.map((r) => (
              <li key={r.id}>
                <article className="card-surface p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <RatingStars value={r.rating} />
                    {r.isSample && <DemoBadge label="Sample review" />}
                  </div>
                  {r.title && <h3 className="type-h4 mt-4">{r.title}</h3>}
                  <p className="mt-2 text-[0.9375rem] leading-relaxed text-white/80">{r.body}</p>
                  <p className="mt-4 text-sm text-text-muted">
                    <span className="font-medium text-white">{r.authorName}</span>
                    {r.authorCity && ` · ${r.authorCity}`} · {formatDate(r.createdAt)}
                  </p>
                </article>
              </li>
            ))}
          </ul>
        )}
      </Block>
    </div>
  );
}
