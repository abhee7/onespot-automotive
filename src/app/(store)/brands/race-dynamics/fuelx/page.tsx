import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, SearchX } from "lucide-react";
import { ListingRows } from "@/components/ecu/listing-row";
import { SpecList } from "@/components/ecu/spec-list";
import { FuelxCard } from "@/components/fuelx/fuelx-card";
import { FuelxFilters } from "@/components/fuelx/fuelx-filters";
import { FuelxSelector } from "@/components/fuelx/fuelx-selector";
import { StateBadge } from "@/components/fuelx/state-badge";
import { ArrowLink } from "@/components/shared/arrow-link";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { filterFuelx, fuelxHref, parseFuelxFilters, PER_PAGE, visibleLines } from "@/lib/ecu/compat";
import { FUELX, FUELX_FACTS, LINES, RACE_DYNAMICS } from "@/lib/ecu/families";
import { getStoreSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";
import { cn } from "@/lib/utils";
import { getFuelxCatalog } from "@/services/fuelx";

export const dynamic = "force-dynamic";

const TITLE = "Race Dynamics FuelX — listings by motorcycle";
const DESCRIPTION = "Race Dynamics FuelX Lite and FuelX Pro+ fuel-injection optimisers at Onespot Automotive, Pune. Check your motorcycle by manufacturer, model, variant and year.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: FUELX.listPath },
  openGraph: { title: `${TITLE} | Onespot Automotive`, description: DESCRIPTION, url: absoluteUrl(FUELX.listPath) },
};

const ENQUIRY_MESSAGE = "Hi Onespot Automotive, is Race Dynamics FuelX available for my motorcycle?";

export default async function FuelxCollectionPage({ searchParams }: PageProps<"/brands/race-dynamics/fuelx">) {
  const [sp, all, settings] = await Promise.all([searchParams, getFuelxCatalog(), getStoreSettings()]);
  const f = parseFuelxFilters(sp, all);
  const shown = filterFuelx(all, f);
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const page = Math.min(f.page, pages);
  const slice = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const lines = visibleLines(all);
  const makers = [...new Map(all.map((e) => [e.maker.slug, e.maker.name]))];
  const inScope = all.filter((e) => (!f.make || e.maker.slug === f.make) && (!f.model || e.modelKey === f.model));
  const models = f.make ? [...new Map(all.filter((e) => e.maker.slug === f.make).map((e) => [e.modelKey, e.model]))] : [];
  const years = [...new Set(inScope.flatMap((e) => e.years))].sort((a, b) => b - a);
  const filtered = !!(f.line || f.make || f.year || f.state || f.price);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl(FUELX.listPath),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageHeader
        eyebrow="Fuel management"
        title="FuelX by motorcycle"
        description="Plug-in fuel-injection optimisers, listed for one motorcycle, configuration and year range at a time. FuelX is a separate product from the PowerTRONIC ECU, with its own compatibility."
        breadcrumbs={[{ label: "Brands", href: "/brands" }, { label: RACE_DYNAMICS.brandName, href: `/brands/${RACE_DYNAMICS.brandSlug}` }, { label: FUELX.name }]}
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="brand" size="lg">
            <a href="#check">
              Check compatibility <ArrowRight data-icon="inline-end" />
            </a>
          </Button>
          <WhatsAppButton whatsappNumber={settings.whatsappNumber} variant="outline-light" message={ENQUIRY_MESSAGE} />
        </div>
      </PageHeader>

      {all.length === 0 ? (
        <section className="container-x section-y">
          <EmptyState as="h2" title="The FuelX listings are being prepared" description={FUELX.notFoundMessage} />
        </section>
      ) : (
        <>
          <section aria-labelledby="fx-lines">
            <div className="container-x section-y-sm">
              <SectionHeading
                id="fx-lines"
                title="Choose your FuelX"
                description={lines.length > 1 ? "Each version has its own list of motorcycles, so check yours for the one you want." : undefined}
              />
              <ul className={cn("mt-8 grid gap-5 sm:mt-10", lines.length > 1 && "lg:grid-cols-2")}>
                {lines.map((l) => {
                  const facts = FUELX_FACTS[l];
                  const count = all.filter((e) => e.line === l).length;
                  return (
                    <li key={l} className="card-surface flex flex-col p-6 sm:p-9">
                      <h3 className="display type-h3">{LINES[l].name}</h3>
                      {facts && <p className="type-body mt-3 text-text-muted">{facts.summary}</p>}
                      {facts && <SpecList rows={facts.specs} className="mt-6" />}
                      <ArrowLink href={`${fuelxHref({ line: l })}#listings`} className="mt-auto pt-5">
                        {count} motorcycle {count === 1 ? "listing" : "listings"}
                        <span className="sr-only"> for {LINES[l].name}</span>
                      </ArrowLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section id="check" aria-labelledby="fx-check" className="scroll-mt-16 border-y border-line bg-ink-2">
            <div className="container-x section-y-sm">
              <SectionHeading
                id="fx-check"
                title="Is it listed for your motorcycle?"
                description="Choose your motorcycle and we show what Race Dynamics lists for it, and what still has to be confirmed."
              />
              <div className="mt-8">
                <FuelxSelector
                  key={`${f.make}|${f.model}`}
                  whatsappNumber={settings.whatsappNumber}
                  initial={{ make: f.make, model: f.model }}
                  entries={all.map(({ image: _image, ...e }) => {
                    void _image; // photos are not needed by the selector
                    return e;
                  })}
                />
              </div>
            </div>
          </section>

          <section id="listings" aria-labelledby="fx-listings" className="scroll-mt-16">
            <div className="container-x section-y-sm">
              <h2 id="fx-listings" className="display type-h2">
                All FuelX listings
              </h2>
              <div className="mt-8">
                <FuelxFilters
                  path={FUELX.listPath}
                  fields={[
                    { name: "line", label: "Product", value: f.line ? LINES[f.line].key : "", empty: "All FuelX", options: lines.map((l) => ({ value: LINES[l].key, label: LINES[l].name })), wide: true },
                    { name: "make", label: "Manufacturer", value: f.make, empty: "All manufacturers", options: makers.map(([value, label]) => ({ value, label })) },
                    { name: "model", label: "Model", value: f.model, empty: f.make ? "All models" : "Choose a manufacturer", disabled: !f.make, options: models.map(([value, label]) => ({ value, label })) },
                    { name: "year", label: "Model year", value: f.year ? String(f.year) : "", empty: "Any year", options: years.map((y) => ({ value: String(y), label: String(y) })) },
                    { name: "state", label: "Compatibility", value: f.state, empty: "Any", options: [{ value: "verified", label: "Officially verified" }, { value: "confirm", label: "Needs confirmation" }] },
                    { name: "price", label: "Price", value: f.price, empty: "Any price", options: [{ value: "listed", label: "Onespot price listed" }, { value: "request", label: "Price on request" }], wide: true },
                  ]}
                />
              </div>
              <p aria-live="polite" className="mt-5 flex min-h-11 flex-wrap items-center gap-x-4 text-[0.9375rem] text-text-muted">
                <span>
                  <span className="font-medium tabular-nums text-white">{shown.length}</span> of <span className="tabular-nums">{all.length}</span> listings
                </span>
                {filtered && (
                  <Link href={`${FUELX.listPath}#listings`} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 hover:text-white">
                    Clear all
                  </Link>
                )}
              </p>

              {slice.length === 0 ? (
                <EmptyState icon={SearchX} title="No listings match these filters" description={FUELX.notFoundMessage} className="mt-6" />
              ) : (
                <ListingRows className="mt-4">
                  {slice.map((e) => (
                    <li key={e.id}>
                      <FuelxCard entry={e} year={f.year} whatsappNumber={settings.whatsappNumber} />
                    </li>
                  ))}
                </ListingRows>
              )}

              {pages > 1 && (
                <nav aria-label="Listing pages" className="mt-10 flex items-center justify-between gap-4">
                  {page > 1 ? <PageLink href={`${fuelxHref({ ...f, page: page - 1 })}#listings`}>
                      <ArrowLeft data-icon="inline-start" /> Previous
                    </PageLink> : <span />}
                  <p className="text-sm tabular-nums text-text-muted">
                    Page {page} of {pages}
                  </p>
                  {page < pages ? <PageLink href={`${fuelxHref({ ...f, page: page + 1 })}#listings`}>
                      Next <ArrowRight data-icon="inline-end" />
                    </PageLink> : <span />}
                </nav>
              )}
            </div>
          </section>

          <section aria-labelledby="fx-legend" className="border-t border-line bg-ink-2">
            <div className="container-x section-y-sm">
              <h2 id="fx-legend" className="type-h3">
                What the labels mean
              </h2>
              <dl className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
                {(
                  [
                    ["verified", "Race Dynamics lists this kit for the motorcycle, configuration and years shown. We still check your exact bike before we supply it."],
                    ["confirm", "Something is still open, such as the year or the number of O2 sensors. We confirm it with you, and with Race Dynamics if needed."],
                    ["unsupported", "Race Dynamics does not currently list this kit for that motorcycle or year."],
                  ] as const
                ).map(([state, text]) => (
                  <div key={state}>
                    <dt>
                      <StateBadge state={state} />
                    </dt>
                    <dd className="mt-3 text-[0.9375rem] leading-relaxed text-text-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        </>
      )}

    </>
  );
}

function PageLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="surface" size="lg">
      <Link href={href}>{children}</Link>
    </Button>
  );
}
