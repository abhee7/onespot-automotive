/**
 * Builds the Race Dynamics PowerTRONIC compatibility dataset from the owner-supplied source document.
 *
 *   npx tsx scripts/powertronic/build-dataset.ts
 *
 * Input:  data/powertronic-source-document.md (source of record; never edited by this script)
 * Output: data/powertronic-compatibility.json
 *         data/powertronic-compatibility.csv   (UTF-8 with BOM, RFC 4180)
 *         data/powertronic-accessories.csv     (UTF-8 with BOM, RFC 4180)
 *
 * Every table row is kept exactly as written (model text, year label, MRP). Nothing is merged or corrected;
 * possible duplicates are only flagged. Exits with code 1 if any row cannot be parsed, any MRP is not a
 * positive integer, or any section has no rows.
 */
import fs from "node:fs";
import path from "node:path";
import { findDuplicateCandidates, fitmentKey, parseYearLabel } from "../../src/lib/powertronic/years";

const ROOT = path.resolve(__dirname, "..", "..");
const SOURCE_REL = "data/powertronic-source-document.md";
const SOURCE = path.join(ROOT, SOURCE_REL);
const OUT_JSON = path.join(ROOT, "data", "powertronic-compatibility.json");
const OUT_CSV = path.join(ROOT, "data", "powertronic-compatibility.csv");
const OUT_ACC_CSV = path.join(ROOT, "data", "powertronic-accessories.csv");

const SOURCE_REF = "Race Dynamics POWERTRONIC Pricelist 2026 (owner-supplied PDF), checked row by row 2026-12-08";

const MANUFACTURERS: Record<string, { name: string; slug: string }> = {
  APRILIA: { name: "Aprilia", slug: "aprilia" },
  BAJAJ: { name: "Bajaj", slug: "bajaj" },
  BENELLI: { name: "Benelli", slug: "benelli" },
  BMW: { name: "BMW", slug: "bmw" },
  BSA: { name: "BSA", slug: "bsa" },
  "HARLEY-DAVIDSON": { name: "Harley-Davidson", slug: "harley-davidson" },
  HERO: { name: "Hero", slug: "hero" },
  HONDA: { name: "Honda", slug: "honda" },
  HUSQVARNA: { name: "Husqvarna", slug: "husqvarna" },
  KAWASAKI: { name: "Kawasaki", slug: "kawasaki" },
  KTM: { name: "KTM", slug: "ktm" },
  MAHINDRA: { name: "Mahindra", slug: "mahindra" },
  "MOTO MORINI": { name: "Moto Morini", slug: "moto-morini" },
  PIAGGIO: { name: "Piaggio", slug: "piaggio" },
  "ROYAL ENFIELD": { name: "Royal Enfield", slug: "royal-enfield" },
  SUZUKI: { name: "Suzuki", slug: "suzuki" },
  TRIUMPH: { name: "Triumph", slug: "triumph" },
  TVS: { name: "TVS", slug: "tvs" },
  YAMAHA: { name: "Yamaha", slug: "yamaha" },
  YEZDI: { name: "Yezdi", slug: "yezdi" },
};
const ACCESSORIES_HEADING = "ACCESSORIES";

type FailedRow = { line: number; text: string; error: string };
type RecordOut = {
  ref: string;
  manufacturer: string;
  manufacturerSlug: string;
  manufacturerHeading: string;
  model: string;
  variant: null;
  yearLabel: string;
  years: number[];
  yearFrom: number | null;
  yearTo: number | null;
  yearsSpecified: boolean;
  referenceMrp: number;
  currency: "INR";
  status: "NEEDS_VERIFICATION";
  sourceType: "SOURCE_DOCUMENT";
  duplicateCandidateOf: string[];
  duplicateReasons: string[];
};
type AccessoryOut = { ref: string; name: string; referenceMrp: number; currency: "INR"; status: "NEEDS_VERIFICATION" };

/** "₹46,500" -> 46500. Throws unless the value is a positive whole number of rupees. */
function parseMrp(raw: string): number {
  const cleaned = raw.trim().replace(/^(?:₹|Rs\.?|INR)\s*/i, "");
  if (!/^\d{1,3}(?:,\d{2,3})*$|^\d+$/.test(cleaned)) throw new Error(`Unreadable MRP "${raw}"`);
  const n = Number(cleaned.replace(/,/g, ""));
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`MRP is not a positive integer: "${raw}"`);
  return n;
}

function splitRow(line: string): string[] {
  const t = line.trim();
  return t.slice(1, t.endsWith("|") ? -1 : undefined).split("|").map((c) => c.trim());
}

const isSeparatorRow = (cells: string[]) => cells.every((c) => /^:?-{3,}:?$/.test(c));

function csvField(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const csvLine = (fields: unknown[]) => fields.map(csvField).join(",");

function main() {
  const text = fs.readFileSync(SOURCE, "utf8").replace(/^﻿/, "");
  const lines = text.split(/\r?\n/);

  const problems: string[] = [];
  const failed: FailedRow[] = [];
  const records: RecordOut[] = [];
  const accessories: AccessoryOut[] = [];
  const sectionRows = new Map<string, number>();
  const sectionOrder: string[] = [];

  let heading: string | null = null;
  let headerSeen = false;

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.trim();
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      heading = h[1];
      headerSeen = false;
      if (heading !== ACCESSORIES_HEADING && !MANUFACTURERS[heading]) {
        problems.push(`line ${lineNo}: unknown section heading "${heading}"`);
      }
      if (sectionRows.has(heading)) problems.push(`line ${lineNo}: section "${heading}" appears more than once`);
      sectionRows.set(heading, 0);
      sectionOrder.push(heading);
      return;
    }
    if (!line.startsWith("|")) return;
    if (!heading) {
      failed.push({ line: lineNo, text: raw, error: "Table row outside any section" });
      return;
    }
    const cells = splitRow(line);
    if (isSeparatorRow(cells)) return;
    if (!headerSeen) {
      const expected = heading === ACCESSORIES_HEADING ? ["Accessory", "Reference MRP"] : ["Model", "Year", "Reference MRP"];
      if (cells.join("|") !== expected.join("|")) {
        failed.push({ line: lineNo, text: raw, error: `Unexpected table header; expected "${expected.join(" | ")}"` });
      }
      headerSeen = true;
      return;
    }

    try {
      if (heading === ACCESSORIES_HEADING) {
        if (cells.length !== 2) throw new Error(`Expected 2 cells, found ${cells.length}`);
        const [name, mrp] = cells;
        if (!name) throw new Error("Empty accessory name");
        accessories.push({
          ref: `PTA-${String(accessories.length + 1).padStart(2, "0")}`,
          name,
          referenceMrp: parseMrp(mrp),
          currency: "INR",
          status: "NEEDS_VERIFICATION",
        });
      } else {
        const m = MANUFACTURERS[heading];
        if (!m) throw new Error(`Unknown manufacturer section "${heading}"`);
        if (cells.length !== 3) throw new Error(`Expected 3 cells, found ${cells.length}`);
        const [model, yearLabel, mrp] = cells;
        if (!model) throw new Error("Empty model");
        if (!yearLabel) throw new Error("Empty year");
        const y = parseYearLabel(yearLabel);
        records.push({
          ref: `PT-${String(records.length + 1).padStart(3, "0")}`,
          manufacturer: m.name,
          manufacturerSlug: m.slug,
          manufacturerHeading: heading,
          model,
          variant: null,
          yearLabel,
          years: y.years,
          yearFrom: y.yearFrom,
          yearTo: y.yearTo,
          yearsSpecified: y.specified,
          referenceMrp: parseMrp(mrp),
          currency: "INR",
          status: "NEEDS_VERIFICATION",
          sourceType: "SOURCE_DOCUMENT",
          duplicateCandidateOf: [],
          duplicateReasons: [],
        });
      }
      sectionRows.set(heading, (sectionRows.get(heading) ?? 0) + 1);
    } catch (e) {
      failed.push({ line: lineNo, text: raw, error: e instanceof Error ? e.message : String(e) });
    }
  });

  // Section checks: every expected manufacturer present, none empty.
  for (const h of Object.keys(MANUFACTURERS)) if (!sectionRows.has(h)) problems.push(`missing manufacturer section "${h}"`);
  if (!sectionRows.has(ACCESSORIES_HEADING)) problems.push(`missing section "${ACCESSORIES_HEADING}"`);
  for (const [h, n] of sectionRows) if (n === 0) problems.push(`section "${h}" has zero parsed rows`);

  // Identical-row guard (same manufacturer + model + variant + year label): reported by fitmentKey, never merged.
  const keys = new Map<string, string>();
  for (const r of records) {
    const k = fitmentKey(r.manufacturerSlug, r.model, r.variant, r.yearLabel);
    const prev = keys.get(k);
    if (prev) console.warn(`note: ${r.ref} has the same fitment key as ${prev} (${k}); kept both, flagged as duplicate candidate`);
    else keys.set(k, r.ref);
  }

  // Duplicate candidates (flag only).
  const byRef = new Map(records.map((r) => [r.ref, r]));
  const dupes = findDuplicateCandidates(
    records.map((r) => ({ id: r.ref, manufacturer: r.manufacturerSlug, model: r.model, variant: r.variant, years: r.years, yearLabel: r.yearLabel })),
  ).map((d) => ({ refs: [...d.ids], reason: d.reason }));
  for (const d of dupes) {
    const [a, b] = d.refs.map((ref) => byRef.get(ref)!);
    a.duplicateCandidateOf.push(b.ref);
    a.duplicateReasons.push(`${d.reason} — with ${b.ref} (${b.yearLabel})`);
    b.duplicateCandidateOf.push(a.ref);
    b.duplicateReasons.push(`${d.reason} — with ${a.ref} (${a.yearLabel})`);
  }

  const manufacturers = sectionOrder
    .filter((h) => h !== ACCESSORIES_HEADING && MANUFACTURERS[h])
    .map((h) => ({ name: MANUFACTURERS[h].name, slug: MANUFACTURERS[h].slug, heading: h, records: sectionRows.get(h) ?? 0 }));

  const distinctModels = new Set(records.map((r) => `${r.manufacturerSlug}\u0000${r.model}`)).size;
  const counts = {
    manufacturers: manufacturers.length,
    distinctModels,
    records: records.length,
    accessories: accessories.length,
    duplicateCandidatePairs: dupes.length,
    recordsInDuplicateCandidates: records.filter((r) => r.duplicateCandidateOf.length > 0).length,
    recordsWithoutYears: records.filter((r) => !r.yearsSpecified).length,
    failed: failed.length,
  };

  const dataset = {
    generatedAt: new Date().toISOString(),
    product: { brand: "Race Dynamics", name: "PowerTRONIC ECU", type: "Motorcycle Piggyback ECU", currency: "INR" },
    source: { type: "SOURCE_DOCUMENT", ref: SOURCE_REF, file: SOURCE_REL },
    counts,
    manufacturers,
    records,
    duplicateCandidates: dupes,
    accessories,
    failed,
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify(dataset, null, 2) + "\n", "utf8");

  const BOM = "﻿";
  const csv = [
    csvLine([
      "ref", "manufacturer", "model", "variant", "year_label", "year_from", "year_to", "years", "reference_mrp_inr",
      "status", "source_type", "source_ref", "duplicate_candidate_of", "duplicate_reason",
    ]),
    ...records.map((r) =>
      csvLine([
        r.ref, r.manufacturer, r.model, r.variant, r.yearLabel, r.yearFrom, r.yearTo, r.years.join(" "), r.referenceMrp,
        r.status, r.sourceType, SOURCE_REF, r.duplicateCandidateOf.join(" "), r.duplicateReasons.join("; "),
      ]),
    ),
  ];
  fs.writeFileSync(OUT_CSV, BOM + csv.join("\r\n") + "\r\n", "utf8");

  const accCsv = [
    csvLine(["ref", "name", "reference_mrp_inr", "status"]),
    ...accessories.map((a) => csvLine([a.ref, a.name, a.referenceMrp, a.status])),
  ];
  fs.writeFileSync(OUT_ACC_CSV, BOM + accCsv.join("\r\n") + "\r\n", "utf8");

  console.log(`Wrote ${path.relative(ROOT, OUT_JSON)}, ${path.relative(ROOT, OUT_CSV)}, ${path.relative(ROOT, OUT_ACC_CSV)}`);
  console.log(JSON.stringify(counts, null, 2));
  for (const m of manufacturers) console.log(`  ${m.name.padEnd(16)} ${m.records}`);
  if (dupes.length) {
    console.log("Duplicate candidates (flagged, not merged):");
    for (const d of dupes) {
      const [a, b] = d.refs.map((ref) => byRef.get(ref)!);
      console.log(`  ${a.ref} ${a.manufacturer} "${a.model}" ${a.yearLabel}  <->  ${b.ref} "${b.model}" ${b.yearLabel}: ${d.reason}`);
    }
  }

  for (const f of failed) problems.push(`line ${f.line}: ${f.error} :: ${f.text.trim()}`);
  if (problems.length) {
    console.error(`\nFAILED: ${problems.length} problem(s):`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
}

main();
