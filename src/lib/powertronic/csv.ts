// CSV helpers for performance-fitment (PowerTRONIC) admin export / import. Pure: no database access.
// RFC 4180 parsing (BOM, quoted fields, embedded commas / quotes / newlines, CRLF or LF) and an Excel-friendly
// serializer (UTF-8 BOM, CRLF line endings, formula-injection guard).

/** Admin CSV columns, in order. This is a contract shared by the admin export, the admin import and the CLI. */
export const FITMENT_CSV_COLUMNS = [
  "id",
  "ref",
  "manufacturer",
  "model",
  "variant",
  "year_label",
  "ecu_version",
  "reference_mrp_inr",
  "mrp_confirmed",
  "onespot_price_inr",
  "price_approved",
  "status",
  "source_type",
  "source_ref",
  "source_url",
  "last_verified_at",
  "active",
  "admin_notes",
  "motorcycle_slug",
] as const;

export type FitmentCsvColumn = (typeof FITMENT_CSV_COLUMNS)[number];

/** One CSV record: every column as text ("" = empty). Booleans are "yes" / "no"; dates are ISO date-times. */
export type FitmentCsvRow = Record<FitmentCsvColumn, string>;

const BOM = "﻿";

/**
 * Parses RFC 4180 CSV text into rows of fields. Handles a leading UTF-8 BOM, quoted fields with "" escapes,
 * embedded commas and line breaks, and CRLF / LF / CR line endings. A trailing line break does not create an
 * empty row. Throws on an unterminated quoted field.
 */
export function parseCsv(text: string): string[][] {
  return parseCsvWithLines(text).map((r) => r.fields);
}

/** Like parseCsv, but also returns the physical (1-based) line on which each row starts. */
export function parseCsvWithLines(text: string): { line: number; fields: string[] }[] {
  const s = text.startsWith(BOM) ? text.slice(1) : text;
  const rows: { line: number; fields: string[] }[] = [];
  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let quotedField = false;
  let line = 1;
  let rowLine = 1;
  let i = 0;

  const endField = () => {
    fields.push(field);
    field = "";
    quotedField = false;
  };
  const endRow = () => {
    endField();
    // skip completely blank lines
    if (!(fields.length === 1 && fields[0] === "")) rows.push({ line: rowLine, fields });
    fields = [];
  };

  while (i < s.length) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      if (c === "\r" || c === "\n") {
        // keep embedded line breaks, normalised to \n
        if (c === "\r" && s[i + 1] === "\n") i++;
        field += "\n";
        line++;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === "" && !quotedField) {
      inQuotes = true;
      quotedField = true;
      i++;
      continue;
    }
    if (c === ",") {
      endField();
      i++;
      continue;
    }
    if (c === "\r" || c === "\n") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      i++;
      endRow();
      line++;
      rowLine = line;
      continue;
    }
    field += c;
    i++;
  }
  if (inQuotes) throw new Error(`Unterminated quoted field starting on line ${rowLine}`);
  if (field !== "" || fields.length > 0 || quotedField) endRow();
  return rows;
}

const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** Escapes one cell: neutralises spreadsheet formulas (prefix ') and quotes when needed. */
export function csvCell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "boolean" ? (v ? "yes" : "no") : String(v);
  if (typeof v === "string" && FORMULA_START.test(s) && !PLAIN_NUMBER.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Reverses the formula guard added by csvCell (a leading ' before = + - @ tab or CR). */
export function unguardCell(v: string): string {
  return /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v;
}

/** Serialises fitment rows in FITMENT_CSV_COLUMNS order with a UTF-8 BOM and CRLF line endings. */
export function serializeFitmentsCsv(rows: FitmentCsvRow[]): string {
  const lines = [FITMENT_CSV_COLUMNS.join(",")];
  for (const r of rows) lines.push(FITMENT_CSV_COLUMNS.map((c) => csvCell(r[c] ?? "")).join(","));
  return BOM + lines.join("\r\n") + "\r\n";
}

/** Structural input for rowToCsvRecord: a PerformanceFitment with manufacturer name and optional motorcycle slug. */
export type FitmentForCsv = {
  id: string;
  ref: string | null;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  ecuVersion: string | null;
  referenceMrp: number | null;
  mrpConfirmedAt: Date | string | null;
  onespotPrice: number | null;
  priceApproved: boolean;
  status: string;
  sourceType: string;
  sourceRef: string | null;
  sourceUrl: string | null;
  lastVerifiedAt: Date | string | null;
  isActive: boolean;
  adminNotes: string | null;
  manufacturer: { name: string };
  motorcycle?: { slug: string } | null;
};

const yesNo = (b: boolean) => (b ? "yes" : "no");
const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : "");
const num = (n: number | null) => (n === null || n === undefined ? "" : String(n));

export function rowToCsvRecord(f: FitmentForCsv): FitmentCsvRow {
  return {
    id: f.id,
    ref: f.ref ?? "",
    manufacturer: f.manufacturer.name,
    model: f.modelName,
    variant: f.variant ?? "",
    year_label: f.yearLabel,
    ecu_version: f.ecuVersion ?? "",
    reference_mrp_inr: num(f.referenceMrp),
    mrp_confirmed: yesNo(!!f.mrpConfirmedAt),
    onespot_price_inr: num(f.onespotPrice),
    price_approved: yesNo(f.priceApproved),
    status: f.status,
    source_type: f.sourceType,
    source_ref: f.sourceRef ?? "",
    source_url: f.sourceUrl ?? "",
    last_verified_at: iso(f.lastVerifiedAt),
    active: yesNo(f.isActive),
    admin_notes: f.adminNotes ?? "",
    motorcycle_slug: f.motorcycle?.slug ?? "",
  };
}

/**
 * Parses admin CSV text into keyed records. Header names are matched case-insensitively; unknown columns are
 * ignored and reported. Values are trimmed and the export's formula guard is removed. `line` is the physical
 * line the record starts on (header = line 1).
 */
export function parseFitmentCsv(text: string): {
  columns: FitmentCsvColumn[];
  unknownColumns: string[];
  rows: { line: number; values: Partial<FitmentCsvRow> }[];
} {
  const parsed = parseCsvWithLines(text);
  if (parsed.length === 0) return { columns: [], unknownColumns: [], rows: [] };
  const header = parsed[0].fields.map((h) => h.trim().toLowerCase());
  const known = new Set<string>(FITMENT_CSV_COLUMNS);
  const columns: FitmentCsvColumn[] = [];
  const unknownColumns: string[] = [];
  const index: [number, FitmentCsvColumn][] = [];
  header.forEach((h, i) => {
    if (known.has(h)) {
      if (!columns.includes(h as FitmentCsvColumn)) {
        columns.push(h as FitmentCsvColumn);
        index.push([i, h as FitmentCsvColumn]);
      }
    } else if (h) unknownColumns.push(h);
  });
  const rows = parsed.slice(1).map((r) => {
    const values: Partial<FitmentCsvRow> = {};
    for (const [i, col] of index) values[col] = unguardCell((r.fields[i] ?? "").trim());
    return { line: r.line, values };
  });
  return { columns, unknownColumns, rows };
}
