// Pure helpers for performance-product fitment records (Race Dynamics PowerTRONIC and similar).
// Shared by the import script, admin forms, storefront selector and tests. No database access here.

export type YearSegment = [from: number, to: number];

export type ParsedYears = {
  /** exactly as written in the source, e.g. "2019–2024 & 2025" or "Not specified" */
  label: string;
  segments: YearSegment[];
  /** every covered model year, ascending, de-duplicated; empty when not specified */
  years: number[];
  yearFrom: number | null;
  yearTo: number | null;
  specified: boolean;
};

const MIN_YEAR = 1950;
const MAX_YEAR = 2100;

/**
 * Parses a year label such as "2014", "2017–2018", "2016–2021 & 2023", "2020 & 2021" or "Not specified".
 * Accepts en dash, em dash or hyphen as range separators and "&", "," or "and" between segments.
 * Throws on anything it cannot read, so bad data is reported instead of silently guessed.
 */
export function parseYearLabel(raw: string): ParsedYears {
  const label = raw.trim().replace(/\s+/g, " ");
  if (!label || /^(not specified|n\/?a|-|—|–|all)$/i.test(label)) {
    return { label: label || "Not specified", segments: [], years: [], yearFrom: null, yearTo: null, specified: false };
  }
  const parts = label.split(/\s*(?:&|,|\band\b)\s*/i).filter(Boolean);
  const segments: YearSegment[] = parts.map((p) => {
    const m = /^(\d{4})(?:\s*[–—-]\s*(\d{4}))?$/.exec(p.trim());
    if (!m) throw new Error(`Unreadable year segment "${p}" in "${raw}"`);
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < MIN_YEAR || to > MAX_YEAR || to < from) throw new Error(`Invalid year range "${p}" in "${raw}"`);
    return [from, to];
  });
  const set = new Set<number>();
  for (const [from, to] of segments) for (let y = from; y <= to; y++) set.add(y);
  const years = [...set].sort((a, b) => a - b);
  return { label, segments, years, yearFrom: years[0], yearTo: years[years.length - 1], specified: true };
}

/** Normalises a model name for duplicate comparison only (never for display). */
export function normalizeModel(name: string): string {
  return name
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

/** Stable identity of a fitment row: manufacturer + exact model + variant + exact year label. */
export function fitmentKey(manufacturerSlug: string, model: string, variant: string | null | undefined, yearLabel: string): string {
  return [manufacturerSlug, normalizeModel(model), normalizeModel(variant ?? ""), yearLabel.replace(/\s+/g, "").replace(/[—-]/g, "–").toLowerCase()].join("|");
}

export type DuplicateInput = { id: string; manufacturer: string; model: string; variant?: string | null; years: number[]; yearLabel: string };
export type DuplicateCandidate = { ids: [string, string]; reason: string };

/**
 * Flags pairs that may describe the same motorcycle generation: same manufacturer + model + variant (after
 * normalisation) whose model years overlap, or where either side has no years. Rows are flagged, never merged.
 */
export function findDuplicateCandidates(rows: DuplicateInput[]): DuplicateCandidate[] {
  const groups = new Map<string, DuplicateInput[]>();
  for (const r of rows) {
    const k = `${r.manufacturer.toLowerCase()}|${normalizeModel(r.model)}|${normalizeModel(r.variant ?? "")}`;
    const g = groups.get(k) ?? [];
    g.push(r);
    groups.set(k, g);
  }
  const out: DuplicateCandidate[] = [];
  for (const g of groups.values()) {
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) {
        const a = g[i];
        const b = g[j];
        if (a.yearLabel.replace(/\s+/g, "") === b.yearLabel.replace(/\s+/g, "")) {
          out.push({ ids: [a.id, b.id], reason: `Same model and identical years (${a.yearLabel})` });
          continue;
        }
        if (!a.years.length || !b.years.length) {
          out.push({ ids: [a.id, b.id], reason: "Same model; one entry has no years specified" });
          continue;
        }
        const overlap = a.years.filter((y) => b.years.includes(y));
        if (overlap.length) out.push({ ids: [a.id, b.id], reason: `Same model; year ranges overlap (${overlap.join(", ")})` });
      }
    }
  }
  return out;
}

/** True when the record explicitly covers the year. Records with no specified years never match a year;
 * callers show them separately ("year not specified — contact us"). */
export function coversYear(years: number[], year: number): boolean {
  return years.includes(year);
}
