import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { FuelxCard } from "@/components/fuelx/fuelx-card";
import { FuelxFilters } from "@/components/fuelx/fuelx-filters";
import { FuelxSelector } from "@/components/fuelx/fuelx-selector";
import { StateBadge } from "@/components/fuelx/state-badge";
import { TechGrid } from "@/components/powertronic/tech-art";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { filterFuelx, fuelxHref, parseFuelxFilters, PER_PAGE, visibleLines } from "@/lib/ecu/compat";
import { FUELX, FUELX_FACTS, LINES, RACE_DYNAMICS } from "@/lib/ecu/families";
import { getStoreSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";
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
      <section aria-labelledby="fx-title" className="relative isolate overflow-hidden border-b border-line bg-ink pt-16 sm:pt-24">
        <TechGrid />
        <div className="container-x pb-12 pt-8 sm:pb-16">
          <Breadcrumbs
            className="mb-8"
            items={[{ label: "Brands", href: "/brands" }, { label: RACE_DYNAMICS.brandName, href: `/brands/${RACE_DYNAMICS.brandSlug}` }, { label: FUELX.name }]}
          />
          <p className="eyebrow mb-5">{RACE_DYNAMICS.brandName} · Fuel management</p>
          <h1 id="fx-title" className="display max-w-5xl text-[clamp(2.25rem,6vw,5.5rem)]">
            Fuel<span className="text-brand">X</span> by motorcycle
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">
            Plug-in fuel-injection optimisers, listed for one motorcycle, configuration and year range at a time. FuelX is a separate product from the PowerTRONIC ECU,
            with its own compatibility.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="lg">
              <a href="#check">
                Check compatibility <ArrowRight data-icon="inline-end" />
              </a>
            </Button>
            <WhatsAppButton whatsappNumber={settings.whatsappNumber} variant="outline-light" message={ENQUIRY_MESSAGE} />
          </div>
        </div>
      </section>

      {all.length === 0 ? (
        <section className="container-x py-20">
          <p className="max-w-xl text-lg text-text-muted">The FuelX listings are being prepared. {FUELX.notFoundMessage}</p>
        </section>
      ) : (
        <>
          <section aria-labelledby="fx-lines" className="border-b border-line">
            <div className="container-x py-12 sm:py-16">
              <h2 id="fx-lines" className="display text-3xl sm:text-4xl">
                Choose your FuelX
              </h2>
              <ul className="mt-8 grid gap-4 md:grid-cols-2">
                {lines.map((l) => {
                  const facts = FUELX_FACTS[l];
                  const count = all.filter((e) => e.line === l).length;
                  return (
                    <li key={l} className="flex flex-col rounded-md border border-line bg-surface p-6">
                      <h3 className="font-heading text-2xl font-bold uppercase tracking-tight">{LINES[l].name}</h3>
                      {facts && <p className="mt-3 text-sm leading-relaxed text-text-muted">{facts.summary}</p>}
                      {facts && (
                        <dl className="mt-5 space-y-2 border-t border-line pt-5 text-sm">
                          {facts.specs.map((s) => (
                            <div key={s.label} className="flex justify-between gap-6">
                              <dt className="text-text-muted">{s.label}</dt>
                              <dd className="text-right">{s.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      <Link href={`${fuelxHref({ line: l })}#listings`} className="mt-auto inline-flex items-center gap-2 pt-6 font-heading text-sm font-semibold uppercase tracking-[0.12em] text-brand hover:text-white">
                        {count} motorcycle {count === 1 ? "listing" : "listings"} <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section id="check" aria-labelledby="fx-check" className="scroll-mt-24 border-b border-line bg-surface/40">
            <div className="container-x py-12 sm:py-16">
              <h2 id="fx-check" className="display text-3xl sm:text-4xl">
                Does it fit your motorcycle?
              </h2>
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

          <section id="listings" aria-labelledby="fx-listings" className="scroll-mt-24">
            <div className="container-x py-12 sm:py-16">
              <h2 id="fx-listings" className="display text-3xl sm:text-4xl">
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
              <p aria-live="polite" className="mt-5 flex flex-wrap items-center gap-3 text-sm text-text-muted">
                <span>
                  <span className="font-semibold tabular-nums text-white">{shown.length}</span> of <span className="tabular-nums">{all.length}</span> listings
                </span>
                {filtered && (
                  <Link href={`${FUELX.listPath}#listings`} className="text-xs underline underline-offset-4 hover:text-white">
                    Clear all
                  </Link>
                )}
              </p>

              {slice.length === 0 ? (
                <p className="mt-10 max-w-xl text-base text-text-muted">No listings match these filters. {FUELX.notFoundMessage}</p>
              ) : (
                <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {slice.map((e) => (
                    <li key={e.id}>
                      <FuelxCard entry={e} year={f.year} whatsappNumber={settings.whatsappNumber} />
                    </li>
                  ))}
                </ul>
              )}

              {pages > 1 && (
                <nav aria-label="Listing pages" className="mt-10 flex items-center justify-between gap-4">
                  {page > 1 ? <PageLink href={`${fuelxHref({ ...f, page: page - 1 })}#listings`}>Previous</PageLink> : <span />}
                  <p className="text-sm tabular-nums text-text-muted">
                    Page {page} of {pages}
                  </p>
                  {page < pages ? <PageLink href={`${fuelxHref({ ...f, page: page + 1 })}#listings`}>Next</PageLink> : <span />}
                </nav>
              )}
            </div>
          </section>

          <section aria-labelledby="fx-legend" className="border-t border-line bg-surface/40">
            <div className="container-x py-10">
              <h2 id="fx-legend" className="font-heading text-[11px] font-semibold uppercase tracking-[0.2em] text-text-muted">
                What the labels mean
              </h2>
              <dl className="mt-5 grid gap-5 md:grid-cols-3 md:gap-8">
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
                    <dd className="mt-3 text-sm leading-relaxed text-text-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        </>
      )}

      <div className="container-x py-10">
        <Link
          href={`/brands/${RACE_DYNAMICS.brandSlug}`}
          className="inline-flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.18em] text-text-muted hover:text-white"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> {RACE_DYNAMICS.brandName}
        </Link>
      </div>
    </>
  );
}

function PageLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-11 items-center rounded-md border border-line px-5 font-heading text-sm font-semibold uppercase tracking-[0.12em] transition-colors hover:border-brand hover:text-brand">
      {children}
    </Link>
  );
}