// CSV helpers for performance-fitment (PowerTRONIC) admin export / import. Pure: no database access.
// RFC 4180 parsing (BOM, quoted fields, embedded commas / quotes / newlines, CRLF or LF) and an Excel-friendly
// serializer (UTF-8 BOM, CRLF line endings, formula-injection guard).

/**
 * Admin CSV columns, in order. This is a contract shared by the admin export, the admin import and the CLI.
 * - onespot_price_inr / price_approved are the Onespot selling price and its approval on the fitment's LISTING product
 *   (Product.price / Product.priceApproved); they are not fitment fields.
 * - listing_sku / listing_status and the pdf_*_text columns are export-only (ignored on import).
 * - generation_source_urls holds several URLs separated by " | ".
 * - updated_at is when the record (or its listing) last changed before the export. It is never written; the import uses
 *   it to refuse rows that would overwrite something newer.
 */
export const FITMENT_CSV_COLUMNS = [
  "id",
  "ref",
  "manufacturer",
  "model",
  "variant",
  "year_label",
  "reference_mrp_inr",
  "mrp_confirmed",
  "pdf_file",
  "pdf_page",
  "pdf_manufacturer_text",
  "pdf_model_text",
  "pdf_year_text",
  "mrp_verification",
  "official_mrp_inr",
  "generation_status",
  "generation_source_urls",
  "official_product_url",
  "discrepancy_notes",
  "status",
  "source_type",
  "source_ref",
  "source_url",
  "last_verified_at",
  "active",
  "admin_notes",
  "motorcycle_slug",
  "listing_sku",
  "listing_status",
  "onespot_price_inr",
  "price_approved",
  "updated_at",
] as const;

export type FitmentCsvColumn = (typeof FITMENT_CSV_COLUMNS)[number];

/** Columns that are exported for reference but never written by the import. */
export const FITMENT_CSV_READ_ONLY_COLUMNS = ["listing_sku", "listing_status", "pdf_manufacturer_text", "pdf_model_text", "pdf_year_text"] as const satisfies readonly FitmentCsvColumn[];

/** Separator used in multi-URL cells (generation_source_urls). */
export const CSV_LIST_SEPARATOR = " | ";

/** Splits a pipe-separated cell into trimmed, non-empty values. */
export function splitCsvList(v: string): string[] {
  return v
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
}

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

/**
 * Structural input for rowToCsvRecord: a PerformanceFitment (all scalar fields) with manufacturer name, optional
 * motorcycle slug and optional listing product. Include `listingProduct: { select: { sku, status, price, priceApproved } }`
 * in the query to export the listing columns; without it they are exported empty.
 */
export type FitmentForCsv = {
  id: string;
  ref: string | null;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  referenceMrp: number | null;
  mrpConfirmedAt: Date | string | null;
  pdfFile: string | null;
  pdfPage: number | null;
  pdfManufacturerText?: string | null;
  pdfModelText?: string | null;
  pdfYearText?: string | null;
  mrpVerification: string;
  officialMrp: number | null;
  generationStatus: string;
  generationSourceUrls: string[];
  officialProductUrl: string | null;
  discrepancyNotes: string | null;
  status: string;
  sourceType: string;
  sourceRef: string | null;
  sourceUrl: string | null;
  lastVerifiedAt: Date | string | null;
  isActive: boolean;
  adminNotes: string | null;
  updatedAt?: Date | string | null;
  manufacturer: { name: string };
  motorcycle?: { slug: string } | null;
  listingProduct?: { sku: string; status: string; price: number; priceApproved: boolean; updatedAt?: Date | string | null } | null;
};

const yesNo = (b: boolean) => (b ? "yes" : "no");
const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : "");
const num = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

export function rowToCsvRecord(f: FitmentForCsv): FitmentCsvRow {
  const l = f.listingProduct ?? null;
  return {
    id: f.id,
    ref: f.ref ?? "",
    manufacturer: f.manufacturer.name,
    model: f.modelName,
    variant: f.variant ?? "",
    year_label: f.yearLabel,
    reference_mrp_inr: num(f.referenceMrp),
    mrp_confirmed: yesNo(!!f.mrpConfirmedAt),
    pdf_file: f.pdfFile ?? "",
    pdf_page: num(f.pdfPage),
    pdf_manufacturer_text: f.pdfManufacturerText ?? "",
    pdf_model_text: f.pdfModelText ?? "",
    pdf_year_text: f.pdfYearText ?? "",
    mrp_verification: f.mrpVerification,
    official_mrp_inr: num(f.officialMrp),
    generation_status: f.generationStatus,
    generation_source_urls: (f.generationSourceUrls ?? []).join(CSV_LIST_SEPARATOR),
    official_product_url: f.officialProductUrl ?? "",
    discrepancy_notes: f.discrepancyNotes ?? "",
    status: f.status,
    source_type: f.sourceType,
    source_ref: f.sourceRef ?? "",
    source_url: f.sourceUrl ?? "",
    last_verified_at: iso(f.lastVerifiedAt),
    active: yesNo(f.isActive),
    admin_notes: f.adminNotes ?? "",
    motorcycle_slug: f.motorcycle?.slug ?? "",
    listing_sku: l?.sku ?? "",
    listing_status: l?.status ?? "",
    onespot_price_inr: l ? num(l.price) : "",
    price_approved: l ? yesNo(l.priceApproved) : "",
    updated_at: [iso(f.updatedAt ?? null), iso(l?.updatedAt ?? null)].sort().at(-1) as string,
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
