import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronRight } from "lucide-react";
import { UNKNOWN_YEAR, selectorHref } from "@/components/powertronic/shared";
import { StatusBadge } from "@/components/powertronic/status-badge";
import { TechGrid } from "@/components/powertronic/tech-art";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { POWERTRONIC, customerFitmentView } from "@/lib/powertronic/constants";
import { formatINR } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { getPowertronicCatalog, type CustomerFitment } from "@/services/powertronic";

export const dynamic = "force-dynamic";

const TITLE = "PowerTRONIC compatible motorcycles — full list";
const DESCRIPTION =
  "Every motorcycle on Onespot Automotive's Race Dynamics PowerTRONIC reference list, by manufacturer, with the model years each listing covers.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: POWERTRONIC.listPath },
  openGraph: { title: `${TITLE} | Onespot Automotive`, description: DESCRIPTION, url: POWERTRONIC.listPath },
};

// Legend wording comes from the same customer rules the rows use.
const LEGEND = [
  customerFitmentView({ status: "OFFICIALLY_VERIFIED", isActive: true }),
  customerFitmentView({ status: "NEEDS_VERIFICATION", isActive: true }),
  customerFitmentView({ status: "NOT_CURRENTLY_SUPPORTED", isActive: true }),
];

const rowHref = (make: string, model: string, r: CustomerFitment) =>
  selectorHref(make, model, r.yearsSpecified ? r.years[r.years.length - 1] : UNKNOWN_YEAR);

const ROW_GRID =
  "gap-x-6 gap-y-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,1fr)_1rem] md:items-center";

const priceText =(r: CustomerFitment) => (r.price ? formatINR(r.price) : "Price on request");

export default async function PowertronicMotorcyclesPage() {
  const [catalog, settings] = await Promise.all([getPowertronicCatalog(), getStoreSettings()]);
  const makers = catalog.manufacturers;

  return (
    <>
      <section aria-labelledby="ptl-title" className="relative isolate overflow-hidden border-b border-line bg-ink">
        <TechGrid />
        <div className="container-x pb-14 pt-14 sm:pb-20 sm:pt-20">
          <Breadcrumbs className="mb-10" items={[{ label: "PowerTRONIC", href: POWERTRONIC.pagePath }, { label: "Motorcycles" }]} />
          <p className="eyebrow mb-6">Race Dynamics · {POWERTRONIC.productName}</p>
          <h1 id="ptl-title" className="display max-w-5xl text-[clamp(2.5rem,6.5vw,6rem)]">
            Motorcycles on the <span className="text-brand">list</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">
            Model names and years exactly as they appear on our PowerTRONIC reference list. Pick a row to check it in the compatibility selector.
          </p>
          {makers.length > 0 && (
            <p className="mt-6 font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">
              <span className="text-white tabular-nums">{makers.length}</span> manufacturers ·{" "}
              <span className="text-white tabular-nums">{catalog.totalRecords}</span> listings
            </p>
          )}
        </div>
      </section>

      {/* Legend */}
      <section aria-labelledby="ptl-legend-title" className="border-b border-line bg-surface/40">
        <div className="container-x py-8">
          <h2 id="ptl-legend-title" className="font-heading text-[11px] font-semibold uppercase tracking-[0.2em] text-text-muted">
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
        </div>
      </section>

      {makers.length === 0 ? (
        <section className="container-x py-20">
          <p className="max-w-xl text-lg text-text-muted">The motorcycle list is being prepared. {POWERTRONIC.notFoundMessage}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="lg">
              <Link href={`${POWERTRONIC.pagePath}#installation`}>Contact our team</Link>
            </Button>
            <WhatsAppButton
              whatsappNumber={settings.whatsappNumber}
              variant="outline-light"
              message="Hi Onespot Automotive, is Race Dynamics PowerTRONIC available for my motorcycle?"
            />
          </div>
        </section>
      ) : (
        <>
          {/* A–Z manufacturer nav */}
          <nav aria-label="Manufacturers" className="border-b border-line">
            <ul className="container-x flex flex-wrap gap-2 py-5">
              {makers.map((m) => (
                <li key={m.slug}>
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

          <div className="container-x space-y-16 py-14 sm:space-y-20 sm:py-20">
            {makers.map((m) => (
              <section key={m.slug} id={m.slug} aria-labelledby={`ptl-${m.slug}`} className="scroll-mt-24">
                <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
                  <h2 id={`ptl-${m.slug}`} className="display text-3xl sm:text-4xl">
                    {m.name}
                  </h2>
                  <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted tabular-nums">
                    {m.models.length} {m.models.length === 1 ? "model" : "models"}
                  </p>
                </div>

                {/* One list: table-like rows from md up, stacked cards on mobile. */}
                <div aria-hidden="true" className={cn(ROW_GRID, "hidden px-2 py-3 font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted md:grid")}>
                  <span>Model</span>
                  <span>Generation / years</span>
                  <span>Status</span>
                  <span>Price</span>
                  <span />
                </div>
                <ul className="mt-4 space-y-3 md:mt-0 md:space-y-0 md:divide-y md:divide-line md:border-t md:border-line">
                  {m.models.flatMap((model) =>
                    model.records.map((r) => (
                      <li key={r.id}>
                        <Link
                          href={rowHref(m.slug, model.key, r)}
                          className={cn(
                            ROW_GRID,
                            "group relative grid rounded-md border pr-10 md:pr-2 border-line bg-surface p-4 text-sm transition-colors hover:border-brand md:rounded-none md:border-0 md:bg-transparent md:px-2 md:py-4 md:hover:bg-surface",
                          )}
                        >
                          <span className="font-medium">{model.name}</span>
                          <span className="tabular-nums text-text-muted">{r.yearLabel}</span>
                          <span className="mt-2 md:mt-0">
                            <StatusBadge view={r.view} />
                          </span>
                          <span className="tabular-nums">{priceText(r)}</span>
                          <ChevronRight
                            className="absolute right-4 top-4 size-4 text-text-muted transition-colors group-hover:text-brand md:static md:justify-self-end"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    )),
                  )}
                </ul>
              </section>
            ))}
          </div>

          <section className="border-t border-line bg-surface/40">
            <div className="container-x flex flex-col gap-6 py-12 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xl text-base text-text-muted">{POWERTRONIC.notFoundMessage}</p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="brand" size="lg">
                  <Link href={`${POWERTRONIC.pagePath}#installation`}>
                    Installation enquiry <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
                <WhatsAppButton
                  whatsappNumber={settings.whatsappNumber}
                  variant="outline-light"
                  message="Hi Onespot Automotive, is Race Dynamics PowerTRONIC available for my motorcycle?"
                />
              </div>
            </div>
          </section>
        </>
      )}

      <div className="container-x py-10">
        <Link
          href={POWERTRONIC.pagePath}
          className="inline-flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-[0.18em] text-text-muted hover:text-white"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to PowerTRONIC
        </Link>
      </div>
    </>
  );
}
