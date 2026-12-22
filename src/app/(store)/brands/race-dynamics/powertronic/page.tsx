import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import {
  GEN_FILTER_LABEL,
  PRICE_FILTER_LABEL,
  collectionHref,
  countRecords,
  filterCollection,
  hasActiveFilters,
  parseCollectionFilters,
  yearOptions,
} from "@/components/powertronic/collection";
import { CollectionFilters } from "@/components/powertronic/collection-filters";
import { ListingCard } from "@/components/powertronic/listing-card";
import { ENQUIRY_ID, SELECTOR_ID } from "@/components/powertronic/shared";
import { StatusBadge } from "@/components/powertronic/status-badge";
import { TechGrid } from "@/components/powertronic/tech-art";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { GENERATION_TBC, MRP_LABEL, POWERTRONIC, customerFitmentView } from "@/lib/powertronic/constants";
import { getStoreSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";
import { getPowertronicCatalog } from "@/services/powertronic";

export const dynamic = "force-dynamic";

const TITLE = "Race Dynamics PowerTRONIC ECU — listings by motorcycle";
const DESCRIPTION =
  "Every motorcycle-specific Race Dynamics PowerTRONIC ECU listing at Onespot Automotive, Pune. Filter by manufacturer, model, model year, ECU generation and price.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // filtered views are variations of the one collection
  alternates: { canonical: POWERTRONIC.listPath },
  openGraph: { title: `${TITLE} | Onespot Automotive`, description: DESCRIPTION, url: absoluteUrl(POWERTRONIC.listPath) },
};

// Legend wording comes from the same customer rules the cards use.
const LEGEND = [
  customerFitmentView({ status: "OFFICIALLY_VERIFIED", isActive: true }),
  customerFitmentView({ status: "NEEDS_VERIFICATION", isActive: true }),
  customerFitmentView({ status: "NOT_CURRENTLY_SUPPORTED", isActive: true }),
];

const ENQUIRY_MESSAGE = "Hi Onespot Automotive, is Race Dynamics PowerTRONIC available for my motorcycle?";

export default async function PowertronicCollectionPage({ searchParams }: PageProps<"/brands/race-dynamics/powertronic">) {
  const [sp, catalog, settings] = await Promise.all([searchParams, getPowertronicCatalog(), getStoreSettings()]);
  const all = catalog.manufacturers;
  const filters = parseCollectionFilters(sp, all);
  const makers = filterCollection(all, filters);
  const shown = countRecords(makers);
  const active = hasActiveFilters(filters);
  const selectedMaker = all.find((m) => m.slug === filters.make);

  const chips = [
    selectedMaker && { label: selectedMaker.name, href: collectionHref({ ...filters, make: "", model: "", year: null }) },
    filters.model && {
      label: selectedMaker?.models.find((m) => m.key === filters.model)?.name ?? filters.model,
      href: collectionHref({ ...filters, model: "", year: null }),
    },
    filters.year && { label: String(filters.year), href: collectionHref({ ...filters, year: null }) },
    filters.gen && { label: GEN_FILTER_LABEL[filters.gen], href: collectionHref({ ...filters, gen: "" }) },
    filters.price && { label: PRICE_FILTER_LABEL[filters.price], href: collectionHref({ ...filters, price: "" }) },
  ].filter((c): c is { label: string; href: string } => !!c);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl(POWERTRONIC.listPath),
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
        { "@type": "ListItem", position: 2, name: "Brands", item: absoluteUrl("/brands") },
        { "@type": "ListItem", position: 3, name: POWERTRONIC.brandName, item: absoluteUrl(`/brands/${POWERTRONIC.brandSlug}`) },
        { "@type": "ListItem", position: 4, name: POWERTRONIC.productName, item: absoluteUrl(POWERTRONIC.listPath) },
      ],
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <section aria-labelledby="ptc-title" className="relative isolate overflow-hidden border-b border-line bg-ink pt-16 sm:pt-24">
        <TechGrid />
        <div className="container-x pb-12 pt-8 sm:pb-16">
          <Breadcrumbs
            className="mb-8"
            items={[
              { label: "Brands", href: "/brands" },
              { label: POWERTRONIC.brandName, href: `/brands/${POWERTRONIC.brandSlug}` },
              { label: POWERTRONIC.productName },
            ]}
          />
          <p className="eyebrow mb-5">{POWERTRONIC.brandName} · Performance electronics</p>
          <h1 id="ptc-title" className="display max-w-5xl text-[clamp(2.25rem,6vw,5.5rem)]">
            PowerTRONIC <span className="text-brand">ECU</span> by motorcycle
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">
            One listing per motorcycle and model-year range, named as on the Race Dynamics price list or official store. We confirm your exact
            bike before installation.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="lg">
              <Link href={`${POWERTRONIC.pagePath}#${SELECTOR_ID}`}>
                Check compatibility <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild variant="outline-light" size="lg">
              <Link href={POWERTRONIC.pagePath}>About PowerTRONIC</Link>
            </Button>
          </div>
          {all.length > 0 && (
            <p className="mt-8 font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">
              <span className="tabular-nums text-white">{all.length}</span> manufacturers ·{" "}
              <span className="tabular-nums text-white">{catalog.totalRecords}</span> listings
            </p>
          )}
        </div>
      </section>

      {all.length === 0 ? (
        <section className="container-x py-20">
          <p className="max-w-xl text-lg text-text-muted">The PowerTRONIC listings are being prepared. {POWERTRONIC.notFoundMessage}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="lg">
              <Link href={`${POWERTRONIC.pagePath}#${ENQUIRY_ID}`}>Contact Onespot Automotive</Link>
            </Button>
            <WhatsAppButton whatsappNumber={settings.whatsappNumber} variant="outline-light" message={ENQUIRY_MESSAGE} />
          </div>
        </section>
      ) : (
        <>
          {/* Filters */}
          <section aria-labelledby="ptc-filter-title" className="border-b border-line bg-surface/40">
            <div className="container-x py-6 sm:py-8">
              <h2 id="ptc-filter-title" className="sr-only">
                Filter listings
              </h2>
              <CollectionFilters
                path={POWERTRONIC.listPath}
                filters={filters}
                makes={all.map((m) => ({ value: m.slug, label: m.name }))}
                models={selectedMaker?.models.map((m) => ({ value: m.key, label: m.name })) ?? []}
                years={yearOptions(all, filters)}
              />
              <div className="mt-5 flex flex-wrap items-center gap-2" aria-live="polite">
                <p className="mr-2 text-sm text-text-muted">
                  <span className="font-semibold tabular-nums text-white">{shown}</span> of{" "}
                  <span className="tabular-nums">{catalog.totalRecords}</span> listings
                </p>
                {chips.map((c) => (
                  <Link
                    key={c.label}
                    href={c.href}
                    scroll={false}
                    className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-line px-2.5 text-xs transition-colors hover:border-brand hover:text-brand"
                  >
                    {c.label}
                    <X className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">Remove filter</span>
                  </Link>
                ))}
                {active && (
                  <Link href={POWERTRONIC.listPath} scroll={false} className="text-xs text-text-muted underline underline-offset-4 hover:text-white">
                    Clear all
                  </Link>
                )}
              </div>
            </div>
          </section>

          {/* Manufacturer quick nav */}
          {!filters.make && makers.length > 1 && (
            <nav aria-label="Manufacturers" className="border-b border-line">
              <ul className="container-x flex gap-2 overflow-x-auto py-4 scrollbar-none sm:flex-wrap">
                {makers.map((m) => (
                  <li key={m.slug} className="shrink-0">
                    <a
                      href={`#${m.slug}`}
                      className="inline-flex h-9 items-center rounded-sm border border-line px-3 font-heading text-xs font-semibold uppercase tracking-[0.08em] transition-colors hover:border-brand hover:text-brand"
                    >
                      {m.name}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {makers.length === 0 ? (
            <section className="container-x py-16">
              <p className="max-w-xl text-base text-text-muted">No listings match these filters. {POWERTRONIC.notFoundMessage}</p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="outline-light" size="lg">
                  <Link href={POWERTRONIC.listPath}>Clear filters</Link>
                </Button>
                <WhatsAppButton whatsappNumber={settings.whatsappNumber} variant="brand" message={ENQUIRY_MESSAGE} />
              </div>
            </section>
          ) : (
            <div className="container-x space-y-14 py-12 sm:space-y-20 sm:py-16">
              {makers.map((m) => (
                <section key={m.slug} id={m.slug} aria-labelledby={`ptc-${m.slug}`} className="scroll-mt-24">
                  <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
                    <h2 id={`ptc-${m.slug}`} className="display text-3xl sm:text-4xl">
                      {m.name}
                    </h2>
                    <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted tabular-nums">
                      {countRecords([m])} {countRecords([m]) === 1 ? "listing" : "listings"}
                    </p>
                  </div>
                  {/* one responsive grid per manufacturer; each card carries its model label (models stay A–Z) */}
                  <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {m.models.flatMap((model) =>
                      model.records.map((r) => (
                        <li key={r.id}>
                          <ListingCard record={r} maker={m.name} model={model.name} year={filters.year} whatsappNumber={settings.whatsappNumber} />
                        </li>
                      )),
                    )}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {/* Legend */}
          <section aria-labelledby="ptc-legend-title" className="border-t border-line bg-surface/40">
            <div className="container-x py-10">
              <h2 id="ptc-legend-title" className="font-heading text-[11px] font-semibold uppercase tracking-[0.2em] text-text-muted">
                What the labels mean
              </h2>
              <dl className="mt-5 grid gap-5 md:grid-cols-3 md:gap-8">
                {LEGEND.map((v) => (
                  <div key={v.label}>
                    <dt>
                      <StatusBadge view={v} />
                    </dt>
                    <dd className="mt-3 text-sm leading-relaxed text-text-muted">{v.explanation}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-8 space-y-2 text-sm leading-relaxed text-text-muted">
                <li>
                  <span className="text-white">ECU generation:</span> V3 or V4 is shown only once it is verified for that motorcycle; otherwise
                  it reads &ldquo;{GENERATION_TBC}&rdquo; and we confirm the right unit with you.
                </li>
                <li>
                  <span className="text-white">Price:</span> the Onespot price is shown once approved; otherwise &ldquo;Price on request&rdquo;.
                  Where shown, the {MRP_LABEL} is the manufacturer&apos;s reference price, not the Onespot price.
                </li>
              </ul>
            </div>
          </section>

          <section className="border-t border-line">
            <div className="container-x flex flex-col gap-6 py-12 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xl text-base text-text-muted">{POWERTRONIC.notFoundMessage}</p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="brand" size="lg">
                  <Link href={`${POWERTRONIC.pagePath}#${ENQUIRY_ID}`}>
                    Installation enquiry <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
                <WhatsAppButton whatsappNumber={settings.whatsappNumber} variant="outline-light" message={ENQUIRY_MESSAGE} />
              </div>
            </div>
          </section>
        </>
      )}

      <div className="container-x py-10">
        <Link
          href={`/brands/${POWERTRONIC.brandSlug}`}
          className="inline-flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.18em] text-text-muted hover:text-white"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> {POWERTRONIC.brandName}
        </Link>
      </div>
    </>
  );
}
