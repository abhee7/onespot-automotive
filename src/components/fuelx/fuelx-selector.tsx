"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EnquireLink } from "@/components/ecu/enquire-link";
import { SelectField } from "@/components/ecu/select-field";
import { Button } from "@/components/ui/button";
import { configKey, fuelxHref, resolveLine, STANDARD_CONFIG, visibleLines, type FuelxEntry } from "@/lib/ecu/compat";
import { LINES } from "@/lib/ecu/families";
import { formatINR } from "@/lib/format";
import { PRICE_ON_REQUEST } from "@/lib/powertronic/constants";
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
    <div className="rounded-panel border border-line bg-surface p-5 shadow-card sm:p-8">
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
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

      <div aria-live="polite" className="mt-7 border-t border-line pt-6">
        {!ready ? (
          <p className="type-body text-text-muted">Choose your motorcycle to see which FuelX products are listed for it.</p>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {answers.map((a) => {
              const name = LINES[a.line].name;
              const bike = `${makerName} ${modelName}`;
              const hit = a.state === "verified" && a.matches.length === 1 ? a.matches[0] : null;
              const message = fuelxMessage({ product: hit?.listing.name ?? name, bike, configuration: hit?.configuration ?? configName, year: query.year });
              return (
                <li key={a.line} className="flex flex-col rounded-card border border-line bg-ink-2 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="type-h3">{name}</h3>
                    <StateBadge state={a.state} />
                  </div>
                  <p className="mt-3 text-[0.9375rem] leading-relaxed text-text-muted">{a.reason}</p>
                  {a.matches.length > 0 && (
                    <ul className="mt-5 divide-y divide-line border-y border-line text-[0.9375rem]">
                      {a.matches.slice(0, 6).map((m) => (
                        <li key={m.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                          <span>
                            {[m.configuration, m.yearLabel].filter(Boolean).join(" · ")}
                          </span>
                          <span className="tabular-nums text-text-muted">{m.listing.price ? formatINR(m.listing.price) : PRICE_ON_REQUEST}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-auto flex flex-col gap-3 pt-6 sm:flex-row">
                    {hit?.listing.href ? (
                      <Button asChild variant="brand" size="lg" className="sm:flex-1">
                        <Link href={hit.listing.href}>
                          View product <ArrowRight data-icon="inline-end" />
                        </Link>
                      </Button>
                    ) : (
                      <EnquireLink
                        message={message}
                        label={a.state === "unsupported" ? "Ask us" : "Enquire"}
                        about={name}
                        whatsappNumber={whatsappNumber}
                        variant={a.state === "unsupported" ? "surface" : "brand"}
                        className="sm:flex-1"
                      />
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
    <SelectField id={id} step={step} label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </SelectField>
  );
}
