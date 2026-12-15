"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Info, MessageCircle, RotateCcw, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { GENERATION_TBC, MRP_LABEL, POWERTRONIC, PRICE_ON_REQUEST, generationLabel } from "@/lib/powertronic/constants";
import { coversYear } from "@/lib/powertronic/years";
import { formatDate, formatINR } from "@/lib/format";
import { useGarage } from "@/lib/stores/garage";
import { buildWhatsAppUrl, generalEnquiryMessage, resolveWhatsAppNumber } from "@/lib/whatsapp";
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

type Selection = { make: string; model: string; year: string };

const selectCls =
  "h-12 w-full appearance-none rounded-md border border-line bg-ink px-3.5 pr-10 text-sm text-white transition-colors hover:border-white/40 focus-visible:border-brand disabled:cursor-not-allowed disabled:opacity-40";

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

  if (manufacturers.length === 0) {
    return <NotFound whatsappNumber={whatsappNumber} heading="The compatibility list is being prepared" />;
  }

  return (
    <div>
      <GarageChips manufacturers={manufacturers} onPick={update} />

      <ol className="grid gap-4 md:grid-cols-3" aria-label="Compatibility check steps">
        <Step n={1} label="Manufacturer" htmlFor="pt-make" active={!sel.make} complete={!!sel.make}>
          <SelectBox
            id="pt-make"
            value={sel.make}
            onChange={(v) => update({ make: v, model: "", year: "" })}
            placeholder="Choose manufacturer"
          >
            {manufacturers.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name}
              </option>
            ))}
          </SelectBox>
        </Step>
        <Step n={2} label="Model" htmlFor="pt-model" active={!!sel.make && !sel.model} complete={!!sel.model}>
          <SelectBox
            id="pt-model"
            value={sel.model}
            disabled={!maker}
            onChange={(v) => {
              const m = maker?.models.find((x) => x.key === v);
              const opts = yearOptions(m);
              // a model listed only without years has exactly one sensible answer
              const autoYear = opts.years.length === 0 && opts.hasUnspecified ? UNKNOWN_YEAR : "";
              update({ make: sel.make, model: v, year: autoYear });
            }}
            placeholder={maker ? "Choose model" : "Choose a manufacturer first"}
          >
            {maker?.models.map((m) => (
              <option key={m.key} value={m.key}>
                {m.name}
              </option>
            ))}
          </SelectBox>
        </Step>
        <Step n={3} label="Model year" htmlFor="pt-year" active={!!sel.model && !sel.year} complete={!!sel.year}>
          <SelectBox
            id="pt-year"
            value={sel.year}
            disabled={!model}
            onChange={(v) => update({ ...sel, year: v })}
            placeholder={model ? "Choose year" : "Choose a model first"}
          >
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
            {hasUnspecified && <option value={UNKNOWN_YEAR}>Year not listed / not sure</option>}
          </SelectBox>
        </Step>
      </ol>

      {/* STEP 4 — results */}
      <div aria-live="polite" className="mt-8">
        {done ? (
          <section aria-labelledby="pt-results-title" className="rounded-md border border-line bg-surface">
            <header className="flex flex-col gap-4 border-b border-line p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
              <div>
                <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
                  <span className="tabular-nums">04</span> · Result{results.length === 1 ? "" : "s"}
                </p>
                <h3 id="pt-results-title" className="mt-2 font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">
                  {maker.name} {model.name}
                  <span className="text-text-muted"> · {year ?? "Year not specified"}</span>
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 self-start sm:self-auto">
              <Link
                href={collectionHref({ make: maker.slug, model: model.key, year })}
                className="inline-flex items-center gap-2 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted transition-colors hover:text-white"
              >
                All listings for this model <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => update({ make: "", model: "", year: "" })}
                className="inline-flex items-center gap-2 self-start font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted transition-colors hover:text-white sm:self-auto"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" /> Start again
              </button>
              </div>
            </header>

            {results.length === 0 ? (
              <div className="p-5 sm:p-7">
                <NotFound whatsappNumber={whatsappNumber} />
              </div>
            ) : (
              <>
                {results.length > 1 && (
                  <p className="flex items-start gap-3 border-b border-line bg-brand-soft px-5 py-4 text-sm leading-relaxed sm:px-7">
                    <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                    More than one PowerTRONIC version covers this year; we&apos;ll confirm yours.
                  </p>
                )}
                <ul className="divide-y divide-line">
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
          <p className="flex items-center gap-3 rounded-md border border-dashed border-line px-5 py-4 text-sm text-text-muted">
            <span className="font-heading text-[11px] font-semibold uppercase tracking-[0.2em] text-brand tabular-nums">04</span>
            Choose your manufacturer, model and year to see the PowerTRONIC listing for your motorcycle.
          </p>
        )}
      </div>

      {!done && (
        <p className="mt-6 text-sm text-text-muted">
          {POWERTRONIC.notFoundMessage}{" "}
          <a
            href={buildWhatsAppUrl(generalEnquiryMessage("PowerTRONIC compatibility for my motorcycle"), resolveWhatsAppNumber(whatsappNumber))}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-white underline decoration-brand underline-offset-4 hover:text-brand"
          >
            Ask on WhatsApp<span className="sr-only"> (opens in a new tab)</span>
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

function Step({
  n,
  label,
  htmlFor,
  active,
  complete,
  children,
}: {
  n: number;
  label: string;
  htmlFor: string;
  active: boolean;
  complete: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "relative rounded-md border bg-surface p-5 transition-colors",
        active ? "border-brand/70" : "border-line",
      )}
    >
      <span aria-hidden="true" className={cn("absolute inset-x-0 top-0 h-[2px] transition-colors", complete ? "bg-brand" : active ? "bg-brand/40" : "bg-transparent")} />
      <label htmlFor={htmlFor} className="mb-3 flex items-baseline gap-3">
        <span className={cn("font-heading text-sm font-semibold tabular-nums", complete || active ? "text-brand" : "text-text-muted")}>
          {String(n).padStart(2, "0")}
        </span>
        <span className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em]">
          <span className="sr-only">Step {n}: </span>
          {label}
        </span>
      </label>
      {children}
    </li>
  );
}

function SelectBox({
  id,
  value,
  onChange,
  placeholder,
  disabled,
  children,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={selectCls}>
        <option value="" disabled>
          {placeholder}
        </option>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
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
  const wa = buildWhatsAppUrl(
    listingWhatsAppMessage({
      listingName: r.listing.name,
      maker,
      model,
      yearLabel: r.yearLabel,
      yearsSpecified: r.yearsSpecified,
      year,
      generation: r.generation ? generationLabel(r.generation) : null,
    }),
    resolveWhatsAppNumber(whatsappNumber),
  );

  return (
    <article className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.3fr_1fr] lg:gap-10">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge view={r.view} />
          <GenerationBadge generation={r.generation} />
        </div>
        <h4 className="mt-4 font-heading text-xl font-bold tracking-tight">
          {r.listing.href ? (
            <Link href={r.listing.href} className="transition-colors hover:text-brand">
              {r.listing.name}
            </Link>
          ) : (
            r.listing.name
          )}
        </h4>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-muted">{r.view.explanation}</p>

        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-line bg-line text-sm">
          <Spec label="Listed model years" value={r.yearsSpecified ? r.yearLabel : "Not specified"} />
          <Spec label="Your model year" value={year ? String(year) : "Not specified"} />
          <Spec label="ECU generation" value={r.generation ? generationLabel(r.generation) : GENERATION_TBC} />
          <Spec label="Verification" value={r.view.label} />
          {r.view.confirmed && r.lastVerifiedAt && <Spec label="Last verified" value={formatDate(r.lastVerifiedAt)} className="col-span-2" />}
        </dl>
      </div>

      <div className="flex flex-col justify-between gap-6 rounded-sm border border-line bg-ink p-5">
        <div>
          <p className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Onespot price</p>
          {r.listing.price ? (
            <p className="mt-2 font-heading text-3xl font-bold tabular-nums">{formatINR(r.listing.price)}</p>
          ) : (
            <p className="mt-2 font-heading text-2xl font-bold uppercase tracking-tight">{PRICE_ON_REQUEST}</p>
          )}
          {r.mrp && (
            <p className="mt-2 text-xs text-text-muted">
              {MRP_LABEL} <span className="tabular-nums text-white">{formatINR(r.mrp)}</span>
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2.5">
          {r.listing.href && (
            <Button asChild variant="brand" size="lg">
              <Link href={r.listing.href}>
                View product <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant={r.listing.href ? "outline-light" : "brand"}
            size="lg"
            onClick={() => {
              prefill(bikeLabel({ maker, model, yearLabel: r.yearLabel, yearsSpecified: r.yearsSpecified, year }));
              goToEnquiryForm();
            }}
          >
            <Wrench data-icon="inline-start" />
            {r.view.available ? "Installation enquiry" : "Ask about alternatives"}
          </Button>
          <Button asChild variant="outline-light" size="lg">
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <MessageCircle data-icon="inline-start" />
              WhatsApp enquiry
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Button>
        </div>
      </div>
    </article>
  );
}

function Spec({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("bg-surface px-4 py-3", className)}>
      <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">{label}</dt>
      <dd className="mt-1 font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function NotFound({ whatsappNumber, heading }: { whatsappNumber: string | null; heading?: string }) {
  return (
    <div className="rounded-md border border-line bg-surface p-6 sm:p-8">
      {heading && <h3 className="mb-3 font-heading text-xl font-bold uppercase tracking-tight">{heading}</h3>}
      <p className="max-w-xl text-base leading-relaxed text-text-muted">{POWERTRONIC.notFoundMessage}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          variant="brand"
          size="lg"
          onClick={() => goToEnquiryForm()}
        >
          <Wrench data-icon="inline-start" /> Contact Onespot Automotive
        </Button>
        <Button asChild variant="outline-light" size="lg">
          <a
            href={buildWhatsAppUrl(generalEnquiryMessage("PowerTRONIC compatibility for my motorcycle"), resolveWhatsAppNumber(whatsappNumber))}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle data-icon="inline-start" /> WhatsApp us
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </Button>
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
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <span className="mr-1 font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">From My Garage</span>
      {picks.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onPick(p.sel)}
          className="inline-flex h-9 items-center rounded-sm border border-line px-3 font-heading text-xs font-semibold tracking-[0.06em] transition-colors hover:border-brand hover:text-brand"
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
