// Official PowerTRONIC / FuelX records -> what the Onespot draft would look like. Pure.
// Bike names, years and configuration come from the parsed official title only. Copy is our own, factual and attributed.
import { ECU_CATEGORY, FUELX, FUELX_FACTS, isFuelxLine, LINES, lineFromFamily, type FuelxLine } from "../../../lib/ecu/families";
import type { ParsedTitle } from "../../../lib/ecu/parse-title";
import { slugify } from "./fitment";
import { parsePriceInr, type Evaluation, type MappedProduct } from "./normalise";
import type { SourceRecord } from "./types";

export type EcuRecord = SourceRecord & { fitment: ParsedTitle; priceUsd?: string | null };

export function isEcuRecord(rec: SourceRecord): rec is EcuRecord {
  const f = rec.fitment as ParsedTitle | undefined;
  return !!f && typeof f === "object" && typeof f.family === "string" && Array.isArray(f.years);
}

type Bike = Pick<ParsedTitle, "manufacturer" | "manufacturerSlug" | "model" | "configuration" | "yearLabel">;

/** "Royal Enfield Bear 650, Three O2 Sensor" */
export const bikeName = (b: Bike) => [[b.manufacturer, b.model].filter(Boolean).join(" "), b.configuration].filter(Boolean).join(", ");

/** "FuelX Pro+ for Royal Enfield Bear 650, Three O2 Sensor (2025)" */
export const fuelxListingName = (line: FuelxLine, b: Bike) => `${LINES[line].name} for ${bikeName(b)} (${b.yearLabel})`;

export function fuelxListingSlug(line: FuelxLine, b: Bike): string {
  const part = (s: string | null) => slugify((s ?? "").replace(/\+/g, " plus").replace(/[–—·]/g, " "));
  return ["fuelx", LINES[line].key, part(b.manufacturerSlug), part(b.model), part(b.configuration), part(b.yearLabel)].filter(Boolean).join("-");
}

export function fuelxCopy(line: FuelxLine, b: Bike): { shortDescription: string; description: string; specs: { label: string; value: string }[] } {
  const name = LINES[line].name;
  const bike = bikeName(b);
  const facts = FUELX_FACTS[line];
  return {
    shortDescription: `Race Dynamics ${name} for the ${bike} (${b.yearLabel}). Our team confirms the exact fitment for your bike before we supply it.`,
    description: [
      ...(facts ? [facts.summary] : []),
      `This listing is for the ${bike} (${b.yearLabel}), as listed on the official Race Dynamics store.${b.configuration ? " Check that your motorcycle matches this exact configuration, because other versions of the same model use a different kit." : ""} Our team confirms the right unit for your motorcycle before we supply it.`,
    ].join("\n\n"),
    specs: [
      { label: "Motorcycle", value: [b.manufacturer, b.model].filter(Boolean).join(" ") },
      { label: "Model years", value: b.yearLabel ?? "" },
      ...(b.configuration ? [{ label: "Motorcycle configuration", value: b.configuration }] : []),
      ...(facts?.specs ?? []),
    ],
  };
}

// The official store reuses some dyno charts on pages of other motorcycles. These charts name one motorcycle, so they
// belong only to that model; on any other listing the picture is kept as a source reference and never shown.
const CHART_MODEL: [file: string, model: string][] = [
  ["KTM-Duke-390-2012-2023-", "Duke 390"],
  ["FuelX-Pro-Duke-390-", "Duke 390"],
  ["FuelX-Pro-Adventure-390-", "Adventure 390"],
  ["KTM-Adv-390-S_X-", "Adventure 390 S/X"],
  ["Hero-Xpulse-210-2025-", "Xpulse 210"],
  ["Himalayan-411-graph-", "Himalayan"],
];

export function showsAnotherMotorcycle(imageUrl: string, model: string | null): boolean {
  const file = imageUrl.split("/").pop() ?? "";
  const chart = CHART_MODEL.find(([prefix]) => file.startsWith(prefix));
  return !!chart && chart[1] !== model;
}

export function mapEcuRecord(rec: EcuRecord): MappedProduct {
  const f = rec.fitment;
  const line = lineFromFamily(f.family);
  const fuelx = line && isFuelxLine(line) ? line : null;
  const price = parsePriceInr(rec.variants[0]?.price);
  const complete = !!(f.manufacturer && f.model && f.yearLabel);
  const copy = fuelx && complete ? fuelxCopy(fuelx, f) : null;
  const name = fuelx && complete ? fuelxListingName(fuelx, f) : rec.title;
  const flags = new Set(rec.reviewFlags ?? []);
  flags.delete("missing_sku"); // the official store publishes no SKUs; listings use our own RD- numbers
  if (line && !complete) flags.add("fitment_unclear");
  return {
    name,
    handle: fuelx && complete ? fuelxListingSlug(fuelx, f) : rec.handle,
    sku: fuelx ? `${LINES[fuelx].listingSkuPrefix}${rec.sourceProductId}` : null,
    categorySlug: ECU_CATEGORY.slug,
    categoryGuessed: false,
    brandSlug: "race-dynamics",
    description: copy?.description ?? "",
    shortDescription: copy?.shortDescription ?? "",
    specs: copy?.specs ?? [],
    tags: fuelx ? ["fuelx", `fuelx-${LINES[fuelx].key}`, FUELX.collectionTag] : [],
    sourceDescriptionHtml: rec.sourceDescriptionHtml ?? null,
    sourcePrice: price && price > 0 ? price : null,
    sourceCompareAtPrice: null,
    variants: [],
    images: [...(rec.images ?? [])].sort((a, b) => a.position - b.position).map((im, i) => ({ sourceUrl: im.url, url: im.url, width: null, height: null, alt: name, sortOrder: i })),
    fitment: {
      entries: complete ? [{ make: f.manufacturer as string, model: f.model as string, yearFrom: f.yearFrom, yearTo: f.yearTo, evidence: rec.title, notes: f.configuration }] : [],
      unclear: line && !complete ? [rec.title] : [],
    },
    flags: [...flags],
  };
}

/** Link decisions that let a PowerTRONIC record or an accessory leave review (see ecu-link.ts). */
export const LINK_CHECKED = "link_checked";

/**
 * FuelX records with a complete title and price are ready to become drafts; their photos wait for permission on the
 * draft itself. PowerTRONIC records stay in review until the link step has compared them with the existing records.
 */
export function evaluateEcuRecord(rec: EcuRecord, opts: { linkChecked?: boolean } = {}): Evaluation {
  const mapped = mapEcuRecord(rec);
  const line = lineFromFamily(rec.fitment.family);
  const problems: string[] = [];
  if (!line) problems.push("not a motorcycle-specific performance product");
  if (line && mapped.fitment.unclear.length) problems.push("manufacturer, model or years missing in the official title");
  if (mapped.sourcePrice === null) problems.push("no published price");
  if (!mapped.images.length) problems.push("no images");
  const valid = problems.length === 0;
  const ready = valid && (line !== "POWERTRONIC" || !!opts.linkChecked);
  return { status: ready ? "READY_TO_IMPORT" : "NEEDS_REVIEW", flags: mapped.flags, valid, problems, mapped, priceMin: mapped.sourcePrice, priceMax: mapped.sourcePrice };
}

/** Changes between the previously staged record and a new extraction. Never compared with Onespot fields. */
export function ecuRecordChanges(prev: SourceRecord, next: SourceRecord): Record<string, { before: unknown; after: unknown }> | null {
  const c: Record<string, { before: unknown; after: unknown }> = {};
  const cmp = (key: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) c[key] = { before: a ?? null, after: b ?? null };
  };
  cmp("title", prev.title, next.title);
  cmp("sourcePrice", prev.variants[0]?.price, next.variants[0]?.price);
  cmp("availability", prev.variants[0]?.sourceAvailable, next.variants[0]?.sourceAvailable);
  cmp("images", prev.images.map((i) => i.url), next.images.map((i) => i.url));
  cmp("description", prev.sourceDescriptionHtml, next.sourceDescriptionHtml);
  return Object.keys(c).length ? c : null;
}