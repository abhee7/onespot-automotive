"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Info, RotateCcw, Wrench } from "lucide-react";
import { EnquireLink } from "@/components/ecu/enquire-link";
import { SelectField } from "@/components/ecu/select-field";
import { ArrowLink } from "@/components/shared/arrow-link";
import { chipClass } from "@/components/shared/chip";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { GENERATION_TBC, MRP_LABEL, POWERTRONIC, PRICE_ON_REQUEST, generationLabel } from "@/lib/powertronic/constants";
import { coversYear } from "@/lib/powertronic/years";
import { formatDate, formatINR } from "@/lib/format";
import { useGarage } from "@/lib/stores/garage";
import { whatsAppLinkProps, generalEnquiryMessage, resolveWhatsAppNumber } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import type { CustomerFitment, PowertronicManufacturer, PowertronicModel } from "@/services/powertronic";
import { collectionHref } from "./collection";
import { GenerationBadge } from "./generation-badge";
import { StatusBadge } from "./status-badge";
import { UNKNOWN_YEAR, bikeLabel, goToEnquiryForm, listingWhatsAppMessage, usePowertronicPrefill } from "./shared";

type Props = {
  manufacturers: PowertronicManufacturer[];
  /** kept for callers; result cards now name the motorcycle-specific listing */
  productName?: string;
  whatsappNumber: string | null;
  initial: { make?: string; model?: string; year?: string };
};

const GENERAL_MESSAGE = generalEnquiryMessage("PowerTRONIC compatibility for my motorcycle");

type Selection = { make: string; model: string; year: string };

function yearOptions(model: PowertronicModel | undefined) {
  if (!model) return { years: [] as number[], hasUnspecified: false };
  const set = new Set<number>();
  for (const r of model.records) for (const y of r.years) set.add(y);
  return { years: [...set].sort((a, b) => b - a), hasUnspecified: model.records.some((r) => !r.yearsSpecified) };
}

/** Drops anything in a deep link that doesn't exist, so a stale URL never shows a wrong result. */
function sanitize(manufacturers: PowertronicManufacturer[], s: Partial<Selection>): Selection {
  const maker = manufacturers.find((m) => m.slug === s.make);
  if (!maker) return { make: "", model: "", year: "" };
  const model = maker.models.find((m) => m.key === s.model);
  if (!model) return { make: maker.slug, model: "", year: "" };
  const { years, hasUnspecified } = yearOptions(model);
  const year =
    (s.year === UNKNOWN_YEAR || (!s.year && years.length === 0)) && hasUnspecified
      ? UNKNOWN_YEAR
      : years.includes(Number(s.year))
        ? String(Number(s.year))
        : "";
  return { make: maker.slug, model: model.key, year };
}

export function CompatibilitySelector({ manufacturers, whatsappNumber, initial }: Props) {
  const [sel, setSel] = useState<Selection>(() => sanitize(manufacturers, initial));

  const maker = manufacturers.find((m) => m.slug === sel.make);
  const model = maker?.models.find((m) => m.key === sel.model);
  const { years, hasUnspecified } = yearOptions(model);

  function update(next: Selection) {
    setSel(next);
    // Shareable URL without a reload or a server round trip (Next.js integrates the native History API).
    const p = new URLSearchParams();
    if (next.make) p.set("make", next.make);
    if (next.model) p.set("model", next.model);
    if (next.year) p.set("year", next.year);
    const qs = p.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
  }

  const results: CustomerFitment[] =
    !model || !sel.year
      ? []
      : sel.year === UNKNOWN_YEAR
        ? model.records.filter((r) => !r.yearsSpecified)
        : model.records.filter((r) => coversYear(r.years, Number(sel.year)));

  const year = sel.year && sel.year !== UNKNOWN_YEAR ? Number(sel.year) : null;
  const done = !!(maker && model && sel.year);
  const general = whatsAppLinkProps(GENERAL_MESSAGE, resolveWhatsAppNumber(whatsappNumber));
  const asksOnWhatsApp = !!general.target;

  if (manufacturers.length === 0) {
    return <NotFound whatsappNumber={whatsappNumber} heading="The compatibility list is being prepared" />;
  }

  return (
    <div>
      <GarageChips manufacturers={manufacturers} onPick={update} />

      <div role="group" aria-label="Compatibility check" className="grid gap-x-4 gap-y-5 rounded-panel border border-line bg-surface p-5 shadow-card sm:p-8 md:grid-cols-3">
        <SelectField id="pt-make" step={1} label="Manufacturer" value={sel.make} onChange={(e) => update({ make: e.target.value, model: "", year: "" })}>
          <option value="" disabled>
            Choose manufacturer
          </option>
          {manufacturers.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="pt-model"
          step={2}
          label="Model"
          value={sel.model}
          disabled={!maker}
          onChange={(e) => {
            const v = e.target.value;
            const opts = yearOptions(maker?.models.find((x) => x.key === v));
            // a model listed only without years has exactly one sensible answer
            const autoYear = opts.years.length === 0 && opts.hasUnspecified ? UNKNOWN_YEAR : "";
            update({ make: sel.make, model: v, year: autoYear });
          }}
        >
          <option value="" disabled>
            {maker ? "Choose model" : "Choose a manufacturer first"}
          </option>
          {maker?.models.map((m) => (
            <option key={m.key} value={m.key}>
              {m.name}
            </option>
          ))}
        </SelectField>
        <SelectField id="pt-year" step={3} label="Model year" value={sel.year} disabled={!model} onChange={(e) => update({ ...sel, year: e.target.value })}>
          <option value="" disabled>
            {model ? "Choose year" : "Choose a model first"}
          </option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
          {hasUnspecified && <option value={UNKNOWN_YEAR}>Year not listed / not sure</option>}
        </SelectField>
      </div>

      {/* STEP 4 — results */}
      <div aria-live="polite" className="mt-6">
        {done ? (
          <section aria-labelledby="pt-results-title">
            <header className="flex flex-col gap-x-8 gap-y-3 pb-5 pt-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="type-label text-brand">{results.length === 1 ? "Result" : "Results"}</p>
                <h3 id="pt-results-title" className="type-h3 mt-1">
                  {maker.name} {model.name}
                  <span className="text-text-muted"> · {year ?? "Year not specified"}</span>
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                <ArrowLink href={collectionHref({ make: maker.slug, model: model.key, year })}>All listings for this model</ArrowLink>
                <button
                  type="button"
                  onClick={() => update({ make: "", model: "", year: "" })}
                  className="inline-flex min-h-11 items-center gap-2 font-heading text-[0.9375rem] font-medium text-text-muted transition-colors hover:text-white"
                >
                  <RotateCcw className="size-4" aria-hidden="true" /> Start again
                </button>
              </div>
            </header>

            {results.length === 0 ? (
              <NotFound whatsappNumber={whatsappNumber} />
            ) : (
              <>
                {results.length > 1 && (
                  <p className="mb-4 flex items-start gap-3 rounded-card border border-line bg-brand-soft p-4 text-[0.9375rem] leading-relaxed sm:px-5">
                    <Info className="mt-1 size-4 shrink-0 text-brand" aria-hidden="true" />
                    More than one PowerTRONIC version covers this year; we&apos;ll confirm yours.
                  </p>
                )}
                <ul className="space-y-4">
                  {results.map((r) => (
                    <li key={r.id}>
                      <ResultCard record={r} maker={maker.name} model={model.name} year={year} whatsappNumber={whatsappNumber} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        ) : (
          <p className="type-body text-text-muted">Choose your manufacturer, model and year to see the PowerTRONIC listing for your motorcycle.</p>
        )}
      </div>

      {!done && (
        <p className="type-small mt-3 text-text-muted">
          {POWERTRONIC.notFoundMessage}{" "}
          <a
            {...general}
            className="font-medium text-white underline decoration-brand underline-offset-4 hover:text-brand"
          >
            {asksOnWhatsApp ? (
              <>
                Ask on WhatsApp<span className="sr-only"> (opens in a new tab)</span>
              </>
            ) : (
              "Contact us"
            )}
          </a>{" "}
          or{" "}
          <Link href={POWERTRONIC.listPath} className="font-medium text-white underline decoration-brand underline-offset-4 hover:text-brand">
            browse all PowerTRONIC listings
          </Link>
          .
        </p>
      )}
    </div>
  );
}

function ResultCard({
  record: r,
  maker,
  model,
  year,
  whatsappNumber,
}: {
  record: CustomerFitment;
  maker: string;
  model: string;
  year: number | null;
  whatsappNumber: string | null;
}) {
  const prefill = usePowertronicPrefill((s) => s.prefill);
  const message = listingWhatsAppMessage({
    listingName: r.listing.name,
    maker,
    model,
    yearLabel: r.yearLabel,
    yearsSpecified: r.yearsSpecified,
    year,
    generation: r.generation ? generationLabel(r.generation) : null,
  });

  return (
    <article className="card-surface grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge view={r.view} />
          <GenerationBadge generation={r.generation} />
        </div>
        <h4 className="type-h3 mt-4">
          {r.listing.href ? (
            <Link href={r.listing.href} className="transition-colors hover:text-brand">
              {r.listing.name}
            </Link>
          ) : (
            r.listing.name
          )}
        </h4>
        <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-text-muted">{r.view.explanation}</p>

        <dl className="mt-6 grid gap-x-8 border-t border-line sm:grid-cols-2">
          <Spec label="Listed model years" value={r.yearsSpecified ? r.yearLabel : "Not specified"} />
          <Spec label="Your model year" value={year ? String(year) : "Not specified"} />
          <Spec label="ECU generation" value={r.generation ? generationLabel(r.generation) : GENERATION_TBC} />
          {r.view.confirmed && r.lastVerifiedAt && <Spec label="Last verified" value={formatDate(r.lastVerifiedAt)} />}
        </dl>
      </div>

      <div className="flex flex-col justify-between gap-6 border-t border-line bg-ink-2 p-5 sm:p-7 lg:border-l lg:border-t-0">
        <div>
          <p className="type-label text-text-muted">Onespot price</p>
          <p className={cn("mt-1 font-heading font-semibold tabular-nums tracking-tight", r.listing.price ? "text-3xl" : "text-2xl")}>
            {r.listing.price ? formatINR(r.listing.price) : PRICE_ON_REQUEST}
          </p>
          {r.mrp && (
            <p className="mt-2 text-[0.8125rem] leading-5 text-text-muted">
              {MRP_LABEL} <span className="tabular-nums text-white">{formatINR(r.mrp)}</span>
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3">
          {r.listing.href && (
            <Button asChild variant="brand" size="lg">
              <Link href={r.listing.href}>
                View product <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant={r.listing.href ? "surface" : "brand"}
            size="lg"
            onClick={() => {
              prefill(bikeLabel({ maker, model, yearLabel: r.yearLabel, yearsSpecified: r.yearsSpecified, year }));
              goToEnquiryForm();
            }}
          >
            <Wrench data-icon="inline-start" />
            {r.view.available ? "Installation enquiry" : "Ask about alternatives"}
          </Button>
          <EnquireLink message={message} label="WhatsApp enquiry" about={r.listing.name} whatsappNumber={whatsappNumber} variant="ghost" />
        </div>
      </div>
    </article>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3">
      <dt className="type-label text-text-muted">{label}</dt>
      <dd className="text-right text-[0.9375rem] tabular-nums">{value}</dd>
    </div>
  );
}

function NotFound({ whatsappNumber, heading }: { whatsappNumber: string | null; heading?: string }) {
  return (
    <div className="card-surface p-6 sm:p-8">
      {heading && <h3 className="type-h3 mb-3">{heading}</h3>}
      <p className="type-body max-w-xl text-text-muted">{POWERTRONIC.notFoundMessage}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="brand" size="lg" onClick={() => goToEnquiryForm()}>
          <Wrench data-icon="inline-start" /> Contact Onespot Automotive
        </Button>
        <EnquireLink message={GENERAL_MESSAGE} label="WhatsApp us" about="PowerTRONIC compatibility" whatsappNumber={whatsappNumber} variant="surface" />
      </div>
    </div>
  );
}

/** Quick picks for saved garage bikes that are linked to a PowerTRONIC listing. */
function GarageChips({ manufacturers, onPick }: { manufacturers: PowertronicManufacturer[]; onPick: (s: Selection) => void }) {
  const hydrated = useHydrated();
  const bikes = useGarage((s) => s.bikes);

  const picks = useMemo(() => {
    if (!hydrated) return [];
    return bikes.flatMap((b) => {
      const candidates: { make: string; model: PowertronicModel }[] = [];
      for (const m of manufacturers)
        for (const model of m.models) if (model.records.some((r) => r.motorcycleSlug === b.motorcycleSlug)) candidates.push({ make: m.slug, model });
      if (!candidates.length) return [];
      const best = candidates.find((c) => c.model.records.some((r) => r.motorcycleSlug === b.motorcycleSlug && coversYear(r.years, b.year))) ?? candidates[0];
      const opts = yearOptions(best.model);
      const year = opts.years.includes(b.year) ? String(b.year) : opts.hasUnspecified ? UNKNOWN_YEAR : "";
      return [{ id: b.id, label: `${b.brandName} ${b.model} ${b.year}`, sel: { make: best.make, model: best.model.key, year } }];
    });
  }, [hydrated, bikes, manufacturers]);

  if (!picks.length) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2.5">
      <span className="type-label mr-1 text-text-muted">From My Garage</span>
      {picks.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onPick(p.sel)}
          className={chipClass()}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
