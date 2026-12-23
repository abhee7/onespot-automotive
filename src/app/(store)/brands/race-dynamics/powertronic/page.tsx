import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, SearchX, X } from "lucide-react";
import { ListingRows } from "@/components/ecu/listing-row";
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
import { ArrowLink } from "@/components/shared/arrow-link";
import { Chip, chipClass } from "@/components/shared/chip";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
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

/** Listings shown per manufacturer until one is chosen; the rest are one link away. */
const PREVIEW = 6;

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

      <PageHeader
        eyebrow="Performance electronics"
        title="PowerTRONIC ECU by motorcycle"
        description="One listing per motorcycle and model-year range, named as on the Race Dynamics price list or official store. We confirm your exact bike before installation."
        breadcrumbs={[
          { label: "Brands", href: "/brands" },
          { label: POWERTRONIC.brandName, href: `/brands/${POWERTRONIC.brandSlug}` },
          { label: POWERTRONIC.productName },
        ]}
      >
        <div className="flex flex-col gap-3 sm:flex-row">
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
          <p className="type-small mt-6 text-text-muted">
            <span className="tabular-nums text-white">{catalog.totalRecords}</span> listings from{" "}
            <span className="tabular-nums text-white">{all.length}</span> manufacturers
          </p>
        )}
      </PageHeader>

      {all.length === 0 ? (
        <section className="container-x section-y">
          <EmptyState as="h2" title="The listings are being prepared" description={POWERTRONIC.notFoundMessage}>
            <Button asChild variant="brand" size="lg">
              <Link href={`${POWERTRONIC.pagePath}#${ENQUIRY_ID}`}>Contact Onespot Automotive</Link>
            </Button>
            <WhatsAppButton whatsappNumber={settings.whatsappNumber} variant="surface" message={ENQUIRY_MESSAGE} />
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="container-x section-y-sm">
            <section aria-labelledby="ptc-filter-title">
              <h2 id="ptc-filter-title" className="type-h3 mb-5">
                Filter listings
              </h2>
              <CollectionFilters
                path={POWERTRONIC.listPath}
                filters={filters}
                makes={all.map((m) => ({ value: m.slug, label: m.name }))}
                models={selectedMaker?.models.map((m) => ({ value: m.key, label: m.name })) ?? []}
                years={yearOptions(all, filters)}
              />
              <div className="mt-5 flex min-h-11 flex-wrap items-center gap-2" aria-live="polite">
                <p className="mr-2 text-[0.9375rem] text-text-muted">
                  <span className="font-medium tabular-nums text-white">{shown}</span> of{" "}
                  <span className="tabular-nums">{catalog.totalRecords}</span> listings
                </p>
                {chips.map((c) => (
                  <Link key={c.label} href={c.href} scroll={false} className={chipClass({ active: true })}>
                    {c.label}
                    <X className="size-4" aria-hidden="true" />
                    <span className="sr-only">Remove filter</span>
                  </Link>
                ))}
                {active && (
                  <Link
                    href={POWERTRONIC.listPath}
                    scroll={false}
                    className="inline-flex min-h-11 items-center px-2 text-sm text-text-muted underline underline-offset-4 hover:text-white"
                  >
                    Clear all
                  </Link>
                )}
              </div>
            </section>

            {!filters.make && makers.length > 1 && (
              <nav aria-label="Manufacturers" className="mt-6 border-t border-line pt-6">
                <ul className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
                  {makers.map((m) => (
                    <li key={m.slug} className="shrink-0">
                      <Chip href={`#${m.slug}`} count={countRecords([m])}>
                        {m.name}
                      </Chip>
                    </li>
                  ))}
                </ul>
              </nav>
            )}

            {makers.length === 0 ? (
              <EmptyState as="h2" icon={SearchX} title="No listings match these filters" description={POWERTRONIC.notFoundMessage} className="mt-8">
                <Button asChild variant="surface" size="lg">
                  <Link href={POWERTRONIC.listPath}>Clear filters</Link>
                </Button>
                <WhatsAppButton whatsappNumber={settings.whatsappNumber} variant="brand" message={ENQUIRY_MESSAGE} />
              </EmptyState>
            ) : (
              <div className="mt-10 space-y-14 sm:mt-14 sm:space-y-20">
                {makers.map((m) => {
                  // models stay A–Z; each row carries its model label
                  const rows = m.models.flatMap((model) => model.records.map((record) => ({ record, model: model.name })));
                  // a long manufacturer is cut to a preview only while other manufacturers follow it
                  const visible = !filters.make && makers.length > 1 && rows.length > PREVIEW + 1 ? rows.slice(0, PREVIEW) : rows;
                  return (
                    <section key={m.slug} id={m.slug} aria-labelledby={`ptc-${m.slug}`} className="scroll-mt-28">
                      <div className="flex items-baseline justify-between gap-4">
                        <h2 id={`ptc-${m.slug}`} className="display type-h2">
                          {m.name}
                        </h2>
                        <p className="shrink-0 text-[0.9375rem] tabular-nums text-text-muted">
                          {rows.length} {rows.length === 1 ? "listing" : "listings"}
                        </p>
                      </div>
                      <ListingRows className="mt-6">
                        {visible.map(({ record, model }) => (
                          <li key={record.id}>
                            <ListingCard record={record} maker={m.name} model={model} year={filters.year} whatsappNumber={settings.whatsappNumber} />
                          </li>
                        ))}
                      </ListingRows>
                      {visible.length < rows.length && (
                        <ArrowLink href={collectionHref({ ...filters, make: m.slug })} className="mt-4">
                          All {rows.length} {m.name} listings
                        </ArrowLink>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>

          {/* Legend */}
          <section aria-labelledby="ptc-legend-title" className="border-t border-line bg-ink-2">
            <div className="container-x section-y-sm">
              <h2 id="ptc-legend-title" className="type-h3">
                What the labels mean
              </h2>
              <dl className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
                {LEGEND.map((v) => (
                  <div key={v.label}>
                    <dt>
                      <StatusBadge view={v} />
                    </dt>
                    <dd className="mt-3 text-[0.9375rem] leading-relaxed text-text-muted">{v.explanation}</dd>
                  </div>
                ))}
              </dl>
              <dl className="mt-8 grid gap-x-10 gap-y-6 border-t border-line pt-8 text-[0.9375rem] leading-relaxed text-text-muted md:grid-cols-2">
                <div>
                  <dt className="font-medium text-white">ECU generation</dt>
                  <dd className="mt-1.5">
                    V3 or V4 is shown only once it is verified for that motorcycle; otherwise it reads &ldquo;{GENERATION_TBC}&rdquo; and we confirm the right unit with
                    you.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-white">Price</dt>
                  <dd className="mt-1.5">
                    The Onespot price is shown once approved; otherwise &ldquo;Price on request&rdquo;. Where shown, the {MRP_LABEL} is the manufacturer&apos;s reference
                    price, not the Onespot price.
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <section aria-labelledby="ptc-help-title" className="border-t border-line">
            <div className="container-x section-y-sm flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 id="ptc-help-title" className="type-h3">
                  Not on the list?
                </h2>
                <p className="type-body mt-2 max-w-xl text-text-muted">{POWERTRONIC.notFoundMessage}</p>
              </div>
              <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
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
    </>
  );
}
