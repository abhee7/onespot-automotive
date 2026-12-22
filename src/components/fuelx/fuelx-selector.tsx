"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { configKey, fuelxHref, resolveLine, STANDARD_CONFIG, visibleLines, type FuelxEntry } from "@/lib/ecu/compat";
import { LINES } from "@/lib/ecu/families";
import { formatINR } from "@/lib/format";
import { PRICE_ON_REQUEST } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { buildWhatsAppUrl, resolveWhatsAppNumber } from "@/lib/whatsapp";
import { fuelxMessage } from "./message";
import { StateBadge } from "./state-badge";

const UNKNOWN = "unknown";

/** Manufacturer → model → configuration → year, then one clear answer per FuelX product. */
export function FuelxSelector({ entries, whatsappNumber, initial }: { entries: FuelxEntry[]; whatsappNumber: string | null; initial?: { make?: string; model?: string } }) {
  const [make, setMake] = useState(initial?.make ?? "");
  const [model, setModel] = useState(initial?.model ?? "");
  const [config, setConfig] = useState("");
  const [year, setYear] = useState("");

  const makers = useMemo(() => [...new Map(entries.map((e) => [e.maker.slug, e.maker.name]))], [entries]);
  const ofMaker = useMemo(() => entries.filter((e) => e.maker.slug === make), [entries, make]);
  const models = useMemo(() => [...new Map(ofMaker.map((e) => [e.modelKey, e.model]))], [ofMaker]);
  const ofModel = useMemo(() => ofMaker.filter((e) => e.modelKey === model), [ofMaker, model]);
  const configs = useMemo(() => [...new Map(ofModel.flatMap((e) => (e.configuration ? [[configKey(e.configuration), e.configuration] as const] : [])))], [ofModel]);
  const years = useMemo(() => [...new Set(ofModel.flatMap((e) => e.years))].sort((a, b) => b - a), [ofModel]);
  const lines = useMemo(() => visibleLines(entries), [entries]);

  const ready = !!model && !!year && (configs.length === 0 || !!config);
  const query = { year: year === UNKNOWN || !year ? null : Number(year), config: configs.length === 0 ? STANDARD_CONFIG : config === UNKNOWN || !config ? null : config };
  const answers = ready ? lines.map((l) => resolveLine(ofModel, l, query)) : [];
  const makerName = makers.find(([s]) => s === make)?.[1] ?? "";
  const modelName = models.find(([k]) => k === model)?.[1] ?? "";
  const configName = configs.find(([k]) => k === config)?.[1] ?? null;

  return (
    <div className="rounded-md border border-line bg-surface p-5 sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field id="fxs-make" step={1} label="Manufacturer" value={make} onChange={(v) => [setMake(v), setModel(""), setConfig(""), setYear("")]} empty="Choose" options={makers} />
        <Field id="fxs-model" step={2} label="Model" value={model} disabled={!make} onChange={(v) => [setModel(v), setConfig(""), setYear("")]} empty="Choose" options={models} />
        <Field
          id="fxs-config"
          step={3}
          label="Variant"
          value={config}
          disabled={!model || configs.length === 0}
          onChange={setConfig}
          empty={model && configs.length === 0 ? "No variants listed" : "Choose"}
          options={configs.length ? [...configs, [STANDARD_CONFIG, "None of these"], [UNKNOWN, "I'm not sure"]] : []}
        />
        <Field id="fxs-year" step={4} label="Model year" value={year} disabled={!model} onChange={setYear} empty="Choose" options={model ? [...years.map((y) => [String(y), String(y)] as const), [UNKNOWN, "Not listed / not sure"]] : []} />
      </div>

      <div aria-live="polite" className="mt-6">
        {!ready ? (
          <p className="text-sm text-text-muted">Choose your motorcycle to see which FuelX products are listed for it.</p>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {answers.map((a) => {
              const name = LINES[a.line].name;
              const bike = `${makerName} ${modelName}`;
              const hit = a.state === "verified" && a.matches.length === 1 ? a.matches[0] : null;
              const wa = buildWhatsAppUrl(fuelxMessage({ product: hit?.listing.name ?? name, bike, configuration: hit?.configuration ?? configName, year: query.year }), resolveWhatsAppNumber(whatsappNumber));
              return (
                <li key={a.line} className="flex flex-col rounded-md border border-line bg-ink p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-heading text-lg font-bold uppercase tracking-tight">{name}</h3>
                    <StateBadge state={a.state} />
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-text-muted">{a.reason}</p>
                  {a.matches.length > 0 && (
                    <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                      {a.matches.slice(0, 6).map((m) => (
                        <li key={m.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                          <span>
                            {[m.configuration, m.yearLabel].filter(Boolean).join(" · ")}
                          </span>
                          <span className="tabular-nums text-text-muted">{m.listing.price ? formatINR(m.listing.price) : PRICE_ON_REQUEST}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-auto flex flex-col gap-2 pt-5 sm:flex-row">
                    {hit?.listing.href ? (
                      <Button asChild variant="brand" size="lg" className="sm:flex-1">
                        <Link href={hit.listing.href}>
                          View product <ArrowRight data-icon="inline-end" />
                        </Link>
                      </Button>
                    ) : (
                      <Button asChild variant={a.state === "unsupported" ? "outline-light" : "brand"} size="lg" className="sm:flex-1">
                        <a href={wa} target="_blank" rel="noopener noreferrer">
                          <MessageCircle data-icon="inline-start" />
                          {a.state === "unsupported" ? "Ask us" : "Enquire"}
                          <span className="sr-only"> about {name} on WhatsApp (opens in a new tab)</span>
                        </a>
                      </Button>
                    )}
                    {a.matches.length > 0 && (
                      <Button asChild variant="outline-light" size="lg" className="sm:flex-1">
                        <Link href={fuelxHref({ line: a.line, make, model })}>See listings</Link>
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function Field({
  id,
  step,
  label,
  value,
  empty,
  options,
  disabled,
  onChange,
}: {
  id: string;
  step: number;
  label: string;
  value: string;
  empty: string;
  options: readonly (readonly [string, string])[];
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 flex items-center gap-2 font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">
        <span className={cn("tabular-nums", disabled ? "" : "text-brand")}>{step}</span> {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 w-full appearance-none rounded-md border border-line bg-ink px-3.5 pr-10 text-sm text-white transition-colors hover:border-white/40 focus-visible:border-brand disabled:cursor-not-allowed disabled:opacity-40"
        >
          <option value="">{empty}</option>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
      </div>
    </div>
  );
}