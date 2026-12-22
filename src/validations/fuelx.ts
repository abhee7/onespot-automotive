// Validation and pure rules for Admin > ECU & Fuel Management (FuelX records, evidence, duplicate review).
// Shared by client forms, server actions and tests: keep it free of server-only imports.
import { z } from "zod";
import { classifyOfficialUrl, EVIDENCE_KINDS, EVIDENCE_LABEL, supportsLine, type EvidenceKind } from "@/lib/ecu/evidence";
import { FUELX, isFuelxLine, LINES, lineFromKey, type FuelxLine, type ProductLine } from "@/lib/ecu/families";
import { FITMENT_STATUSES } from "@/lib/powertronic/constants";
import { isHttpsUrl } from "./powertronic";

const id = z.string().trim().min(1).max(64);
const note = z.string().trim().max(500);

export const fuelxLineSchema = z.enum(FUELX.lines, "Choose FuelX Lite, Pro or Pro+");

// ─────────────────────────────── Evidence

/** The FuelX or PowerTRONIC product a text names; null when it names none (or several). */
export function namedLine(text: string): ProductLine | null {
  const t = text.replace(/[–—]/g, "-");
  const hits: ProductLine[] = [];
  if (/power\s?tronic\b/i.test(t)) hits.push("POWERTRONIC");
  if (/fuelx[\s-]*lite\b/i.test(t)) hits.push("FUELX_LITE");
  if (/fuelx[\s-]*pro\s*(\+|plus\b)/i.test(t)) hits.push("FUELX_PRO_PLUS");
  else if (/fuelx[\s-]*pro\b/i.test(t)) hits.push("FUELX_PRO");
  return hits.length === 1 ? hits[0] : null;
}

const ADDRESS_KINDS: readonly EvidenceKind[] = ["PRODUCT_PAGE", "INSTALLATION_MANUAL", "CALIBRATION_MAP"];
const QUOTE_MIN = 5;
const CONFIRMATION_MIN = 10;

export type EvidenceDraft = { kind: EvidenceKind; url: string; title: string; quote: string };
export type EvidenceIssue = { path: "kind" | "url" | "quote"; message: string };

/**
 * Whether a piece of evidence may be recorded for this product line. A stronger kind than the address shows is refused,
 * and so is a page of another product: FuelX Lite, Pro and Pro+ and PowerTRONIC never prove each other.
 */
export function evidenceIssues(e: EvidenceDraft, line: ProductLine): EvidenceIssue[] {
  const issues: EvidenceIssue[] = [];
  const lineName = LINES[line].name;
  if (e.url && !isHttpsUrl(e.url)) return [{ path: "url", message: "Enter a full https:// address" }];
  if (ADDRESS_KINDS.includes(e.kind)) {
    const found = classifyOfficialUrl(e.url);
    if (found !== e.kind) {
      issues.push({
        path: "url",
        message:
          found === "UNVERIFIED"
            ? `${EVIDENCE_LABEL[e.kind]} needs the address of that page or file on powertronicecu.com or racedynamics.com`
            : `This address is an ${EVIDENCE_LABEL[found].toLowerCase()}. Choose that kind instead`,
      });
    } else if (e.kind !== "CALIBRATION_MAP" && !supportsLine(e, line)) {
      issues.push({ path: "url", message: `This page is for another product, not for ${lineName}` });
    } else if (e.kind === "PRODUCT_PAGE" && line !== "POWERTRONIC") {
      // the store address names the product: fuelx-lite-... or fuelx-pro-... (used for Pro+)
      const isLite = /\/product\/fuelx-lite\b/i.test(e.url);
      if (isLite !== (line === "FUELX_LITE")) issues.push({ path: "url", message: `This page is for ${isLite ? LINES.FUELX_LITE.name : "FuelX Pro+"}, not for ${lineName}` });
    }
  }
  const named = namedLine(`${e.title} ${e.quote}`);
  if (named && named !== line) issues.push({ path: "quote", message: `The text names ${LINES[named].name}, but this record is for ${lineName}` });
  if ((e.kind === "PRODUCT_PAGE" || e.kind === "INSTALLATION_MANUAL") && e.quote.length < QUOTE_MIN) {
    issues.push({ path: "quote", message: "Copy the words that name this motorcycle" });
  }
  if (e.kind === "MANUFACTURER_CONFIRMATION" && e.quote.length < CONFIRMATION_MIN) {
    issues.push({ path: "quote", message: "Say who at Race Dynamics confirmed it, when and how" });
  }
  if ((e.kind === "OWNER_PDF" || e.kind === "UNVERIFIED") && !e.quote && !e.url) issues.push({ path: "quote", message: "Describe what you saw and where" });
  return issues;
}

export const evidenceSchema = z.object({
  kind: z.enum(EVIDENCE_KINDS),
  url: z.string().trim().max(500),
  title: z.string().trim().max(300),
  quote: z.string().trim().max(1000),
  yearsText: z.string().trim().max(100),
  /** PowerTRONIC only */
  generation: z.enum(["V3", "V4"]).nullable().default(null),
});
export type EvidenceInput = z.input<typeof evidenceSchema>;
export type EvidenceData = z.infer<typeof evidenceSchema>;
export const EMPTY_EVIDENCE: EvidenceInput = { kind: "PRODUCT_PAGE", url: "", title: "", quote: "", yearsText: "", generation: null };

// ─────────────────────────────── Record form

const recordShape = {
  manufacturerId: z.string().trim().max(64),
  /** used when manufacturerId is empty; a new manufacturer is created inactive */
  newManufacturer: z.string().trim().max(80),
  modelName: z.string().trim().min(1, "Enter the model name exactly as listed").max(200),
  variant: z.string().trim().max(200),
  /** read by the server: a label copied from an official manual ("2023+") may be kept, but not typed in */
  yearLabel: z.string().trim().min(1, "Enter the years, e.g. 2019–2024 or Not specified").max(100),
  adminNotes: z.string().trim().max(2000),
  changeNote: z.string().trim().max(300),
};

export const fuelxRecordSchema = z
  .object({ line: fuelxLineSchema, ...recordShape, evidence: evidenceSchema.nullable() })
  .superRefine((v, ctx) => {
    if (!v.manufacturerId && v.newManufacturer.length < 2) ctx.addIssue({ code: "custom", path: ["manufacturerId"], message: "Choose a manufacturer or enter a new one" });
    if (v.evidence) for (const i of evidenceIssues(v.evidence, v.line)) ctx.addIssue({ code: "custom", path: ["evidence", i.path], message: i.message });
  });
export type FuelxRecordInput = z.input<typeof fuelxRecordSchema>;
export type FuelxRecordData = z.infer<typeof fuelxRecordSchema>;
/** Kept here, not in the form: a server page cannot read a value exported by a client component. */
export const EMPTY_FUELX_RECORD: FuelxRecordInput = { line: "FUELX_LITE", manufacturerId: "", newManufacturer: "", modelName: "", variant: "", yearLabel: "", adminNotes: "", changeNote: "", evidence: null };

// ─────────────────────────────── Status, archive, duplicate review

export const fuelxStatusSchema = z.object({ status: z.enum(FITMENT_STATUSES), note });
export type FuelxStatusInput = z.infer<typeof fuelxStatusSchema>;

export const fuelxArchiveSchema = z.object({ archived: z.boolean(), note });
export type FuelxArchiveInput = z.infer<typeof fuelxArchiveSchema>;

export const ECU_GROUPS = ["fuelx", "powertronic"] as const;
export type EcuGroup = (typeof ECU_GROUPS)[number];

/** PerformanceFitmentChange.field used to store a duplicate review. One row is written on each of the two records. */
export const DUPLICATE_REVIEW_FIELD = "duplicateReview";
const KEPT = "KEPT_BOTH";
const REOPENED = "REOPENED";

export const duplicateReviewSchema = z
  .object({ a: id, b: id, kept: z.boolean(), note: z.string().trim().max(500) })
  .refine((v) => v.a !== v.b, { path: ["b"], message: "Choose two different records" })
  .refine((v) => !v.kept || v.note.length >= 5, { path: ["note"], message: "Say why both records are correct" });
export type DuplicateReviewInput = z.infer<typeof duplicateReviewSchema>;

export const duplicateReviewValue = (otherId: string, kept: boolean) => `${kept ? KEPT : REOPENED} ${otherId}`;
export const pairKey = (a: string, b: string) => [a, b].sort().join("|");

/** Pairs an admin has reviewed and kept (as pairKey values). The newest decision for a pair counts. */
export function reviewedPairs(rows: readonly { fitmentId: string; newValue: string | null; createdAt: Date }[]): Set<string> {
  const latest = new Map<string, { at: number; kept: boolean }>();
  for (const r of rows) {
    const m = /^(KEPT_BOTH|REOPENED) (\S+)$/.exec(r.newValue ?? "");
    if (!m) continue;
    const key = pairKey(r.fitmentId, m[2]);
    const prev = latest.get(key);
    if (!prev || r.createdAt.getTime() >= prev.at) latest.set(key, { at: r.createdAt.getTime(), kept: m[1] === KEPT });
  }
  return new Set([...latest].filter(([, v]) => v.kept).map(([k]) => k));
}

// ─────────────────────────────── List filters

export const FUELX_BULK_MAX = 1000;
const LINE_KEYS = ["lite", "pro", "pro-plus"] as const;

export const fuelxFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  line: z.enum(LINE_KEYS).optional(),
  mfr: id.optional(),
  status: z.enum(FITMENT_STATUSES).optional(),
  ev: z.enum([...EVIDENCE_KINDS, "none"]).optional(),
  img: z.enum(["uploaded", "authorized", "pending", "none"]).optional(),
  price: z.enum(["none", "unapproved", "approved"]).optional(),
  listing: z.enum(["published", "draft", "archived", "none"]).optional(),
  active: z.enum(["yes", "no"]).optional(),
  dup: z.literal("only").optional(),
});
export type FuelxFilters = z.infer<typeof fuelxFilterSchema>;

/** Lenient: an unknown value in the address is dropped instead of failing the page. */
export function parseFuelxFilters(get: (k: string) => string | undefined): FuelxFilters {
  const out: Record<string, string> = {};
  for (const k of Object.keys(fuelxFilterSchema.shape) as (keyof FuelxFilters)[]) {
    const r = fuelxFilterSchema.shape[k].safeParse(get(k) || undefined);
    if (r.success && r.data !== undefined) out[k] = r.data;
  }
  return out as FuelxFilters;
}

export function fuelxLineFromKey(key: string | undefined): FuelxLine | null {
  const l = lineFromKey(key);
  return isFuelxLine(l) ? l : null;
}

// ─────────────────────────────── Bulk (ADMIN only)

const price = z.number({ error: "Enter a whole number of rupees" }).int("Whole rupees only").min(1, "Must be at least ₹1").max(10_000_000).nullable();

export const fuelxBulkSchema = z
  .object({
    ids: z.array(id).max(FUELX_BULK_MAX, `Select at most ${FUELX_BULK_MAX} records at a time`).optional(),
    /** every record matching the filters; `expected` is the number the admin confirmed */
    match: z.object({ filters: fuelxFilterSchema, expected: z.number().int().min(1).max(FUELX_BULK_MAX, `At most ${FUELX_BULK_MAX} records at a time. Narrow the filters`) }).optional(),
    op: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("status"), status: z.enum(FITMENT_STATUSES) }),
      /** null clears the price; a changed price loses its approval unless `approve` is set */
      z.object({ kind: z.literal("price"), price, approve: z.boolean() }),
      z.object({ kind: z.literal("approve"), approved: z.boolean() }),
      z.object({ kind: z.literal("publish"), publish: z.boolean() }),
      z.object({ kind: z.literal("archive"), archived: z.boolean() }),
    ]),
    note,
  })
  .superRefine((v, ctx) => {
    const hasIds = !!v.ids?.length;
    if (hasIds === !!v.match) ctx.addIssue({ code: "custom", path: ["ids"], message: hasIds ? "Choose either selected rows or all matching rows, not both" : "Select at least one record" });
    if (v.op.kind === "price" && v.op.approve && v.op.price === null) ctx.addIssue({ code: "custom", path: ["op", "approve"], message: "Set a price before approving it" });
  });
export type FuelxBulkInput = z.infer<typeof fuelxBulkSchema>;
