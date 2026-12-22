// Validation for the admin "Catalogue → Race Dynamics → PowerTRONIC" screens.
// Shared by client forms (zodResolver) and server actions — keep it free of server-only imports.
import { z } from "zod";
import type { EcuGenerationStatus, ImageMatchStatus, MrpVerification, ProductStatus } from "@/generated/prisma/enums";
import { FITMENT_SOURCE_TYPES, FITMENT_STATUSES } from "@/lib/powertronic/constants";
import { parseYearLabel } from "@/lib/powertronic/years";
import { isGenerationProofUrl } from "./powertronic-matching";

const id = z.string().trim().min(1).max(64);
/** Largest number of records one bulk action (incl. "select all matching") may touch. */
export const BULK_MAX = 5000;
const money = z.number({ error: "Enter a whole number of rupees" }).int("Whole rupees only");

export const fitmentStatusSchema = z.enum(FITMENT_STATUSES);
export const fitmentSourceTypeSchema = z.enum(FITMENT_SOURCE_TYPES);

// ─────────────────────────────── Generation / MRP / image enums (mirror the Prisma enums)

export const ECU_GENERATION_STATUSES = [
  "V3_VERIFIED",
  "V4_VERIFIED",
  "MULTIPLE_VERSIONS",
  "NEEDS_MANUFACTURER_CONFIRMATION",
  "NOT_FOUND_ON_OFFICIAL_SITE",
] as const satisfies readonly EcuGenerationStatus[];
export type EcuGenerationStatusValue = (typeof ECU_GENERATION_STATUSES)[number];

export const ECU_GENERATION_LABEL: Record<EcuGenerationStatusValue, string> = {
  V3_VERIFIED: "V3 verified",
  V4_VERIFIED: "V4 verified",
  MULTIPLE_VERSIONS: "Multiple versions",
  NEEDS_MANUFACTURER_CONFIRMATION: "Needs manufacturer confirmation",
  NOT_FOUND_ON_OFFICIAL_SITE: "Not found on official site",
};

/** Generation statuses that claim a verified V3 / V4 fact and therefore need official proof. */
export const PROVEN_GENERATION_STATUSES = ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS"] as const satisfies readonly EcuGenerationStatusValue[];
export const needsOfficialGenerationProof = (s: string): boolean => (PROVEN_GENERATION_STATUSES as readonly string[]).includes(s);

export const MRP_VERIFICATIONS = ["PDF_ONLY", "MATCHES_OFFICIAL", "DIFFERS_FROM_OFFICIAL"] as const satisfies readonly MrpVerification[];
export type MrpVerificationValue = (typeof MRP_VERIFICATIONS)[number];
export const MRP_VERIFICATION_LABEL: Record<MrpVerificationValue, string> = {
  PDF_ONLY: "PDF only",
  MATCHES_OFFICIAL: "Matches official",
  DIFFERS_FROM_OFFICIAL: "Differs from official",
};

export const IMAGE_MATCH_STATUSES = ["EXACT_BIKE_PHOTO", "GALLERY_PHOTO", "GENERIC_GENERATION_PHOTO", "IMAGE_NOT_FOUND"] as const satisfies readonly ImageMatchStatus[];
export type ImageMatchStatusValue = (typeof IMAGE_MATCH_STATUSES)[number];
export const IMAGE_MATCH_LABEL: Record<ImageMatchStatusValue, string> = {
  EXACT_BIKE_PHOTO: "Exact bike photo",
  GALLERY_PHOTO: "Gallery photo",
  GENERIC_GENERATION_PHOTO: "Generic generation photo",
  IMAGE_NOT_FOUND: "Image not found",
};

export const LISTING_STATUS_LABEL: Record<ProductStatus, string> = {
  DRAFT: "Draft",
  NEEDS_REVIEW: "Needs review",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
};

/** Hosts accepted as an official PowerTRONIC source for "Officially verified". */
export const OFFICIAL_SOURCE_HOSTS = ["racedynamics.com", "powertronicecu.com"] as const;

export function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** True for https URLs on racedynamics.com / powertronicecu.com (or a subdomain of them). Same rule as the importer. */
export function isOfficialSourceUrl(v: string | null | undefined): boolean {
  if (!v) return false;
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    return OFFICIAL_SOURCE_HOSTS.some((d) => h === d || h.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

export function yearLabelError(label: string): string | null {
  try {
    parseYearLabel(label);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Unreadable year label";
  }
}

export function isHttpsUrl(v: string): boolean {
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Splits a textarea (one URL per line, or comma/space separated) into a trimmed, de-duplicated list. */
export function splitUrls(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))];
}

const OFFICIAL_URL_MSG = "Officially verified needs an official source URL on racedynamics.com or powertronicecu.com";
const CONFIRMATION_NOTE_MSG = "Describe the manufacturer confirmation (who, when, how) in the source reference or a note";

// ─────────────────────────────── ECU generation evidence (single record and bulk share one rule)

export const GENERATION_URLS_MAX = 10;
export const GENERATION_PROOF_MSG = "V3 / V4 / multiple versions needs at least one official https source URL on powertronicecu.com or racedynamics.com: a product page, manual or other specific page. The homepage or a calibration map alone is not proof";

export type GenerationIssue = { path: "sourceUrls" | "notes"; message: string };

/**
 * The generation-evidence rule (pure, unit-tested):
 * - every source URL must be a full https:// URL (at most 10);
 * - V3_VERIFIED, V4_VERIFIED and MULTIPLE_VERSIONS need at least one official page that is not just a calibration map
 *   (isGenerationProofUrl);
 * - NOT_FOUND_ON_OFFICIAL_SITE needs at least one URL (the page that was checked);
 * - every status needs notes (what was checked / why) — NEEDS_MANUFACTURER_CONFIRMATION included.
 */
export function generationEvidenceIssues(v: { status: string; sourceUrls: string[]; notes: string }): GenerationIssue[] {
  const issues: GenerationIssue[] = [];
  const urls = v.sourceUrls.map((u) => u.trim()).filter(Boolean);
  if (urls.length > GENERATION_URLS_MAX) issues.push({ path: "sourceUrls", message: `At most ${GENERATION_URLS_MAX} source URLs` });
  const bad = urls.find((u) => !isHttpsUrl(u) || u.length > 500);
  if (bad) issues.push({ path: "sourceUrls", message: `Not a full https:// URL: ${bad.slice(0, 80)}` });
  if (needsOfficialGenerationProof(v.status) && !urls.some(isGenerationProofUrl)) issues.push({ path: "sourceUrls", message: GENERATION_PROOF_MSG });
  if (v.status === "NOT_FOUND_ON_OFFICIAL_SITE" && urls.length === 0) issues.push({ path: "sourceUrls", message: "Add the official page(s) you checked" });
  if (!v.notes.trim()) {
    issues.push({
      path: "notes",
      message:
        v.status === "MULTIPLE_VERSIONS"
          ? "Explain which versions exist and how a customer tells them apart"
          : v.status === "NOT_FOUND_ON_OFFICIAL_SITE"
            ? "Describe what was searched on the official sites"
            : "Add a note: what was checked and why",
    });
  }
  return issues;
}

const urlList = z.array(z.string().trim().max(500)).max(50);

export const generationSchema = z
  .object({
    generationStatus: z.enum(ECU_GENERATION_STATUSES),
    sourceUrls: urlList,
    notes: z.string().trim().max(2000),
    officialProductUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || isOfficialSourceUrl(v), "Must be an https page on powertronicecu.com or racedynamics.com"),
    changeNote: z.string().trim().max(300),
  })
  .superRefine((v, ctx) => {
    for (const i of generationEvidenceIssues({ status: v.generationStatus, sourceUrls: v.sourceUrls, notes: v.notes })) ctx.addIssue({ code: "custom", path: [i.path], message: i.message });
  });
export type GenerationInput = z.infer<typeof generationSchema>;

// ─────────────────────────────── Listing product: Onespot price, approval, publishing

export const listingPriceSchema = z
  .object({
    /** null clears the Onespot price (stored as 0) and its approval. */
    price: money.min(1, "Must be at least ₹1").max(10_000_000).nullable(),
    approve: z.boolean(),
    note: z.string().trim().max(500),
  })
  .superRefine((v, ctx) => {
    if (v.approve && v.price === null) ctx.addIssue({ code: "custom", path: ["approve"], message: "Set an Onespot price before approving it" });
  });
export type ListingPriceInput = z.infer<typeof listingPriceSchema>;

export const listingApprovalSchema = z.object({ approved: z.boolean(), note: z.string().trim().max(500) });
export type ListingApprovalInput = z.infer<typeof listingApprovalSchema>;

export const listingPublishSchema = z.object({ publish: z.boolean(), note: z.string().trim().max(500) });
export type ListingPublishInput = z.infer<typeof listingPublishSchema>;

// ─────────────────────────────── Single record form
// The Onespot price, its approval and publishing live on the listing product (separate actions above).

export const fitmentSchema = z
  .object({
    manufacturerId: z.string().trim().min(1, "Choose a manufacturer").max(64),
    modelName: z.string().trim().min(1, "Enter the model name exactly as listed").max(200),
    variant: z.string().trim().max(120),
    yearLabel: z
      .string()
      .trim()
      .min(1, "Enter a year label, e.g. 2019–2024 & 2025 or Not specified")
      .max(100)
      .refine((v) => yearLabelError(v) === null, { error: "Unreadable year label. Use e.g. 2017, 2017–2019, 2016–2021 & 2023 or Not specified" }),
    referenceMrp: money.min(0, "Cannot be negative").max(10_000_000).nullable(),
    mrpConfirmed: z.boolean(),
    status: fitmentStatusSchema,
    sourceType: fitmentSourceTypeSchema,
    sourceRef: z.string().trim().max(500),
    sourceUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || isHttpUrl(v), "Enter a full http(s) URL"),
    lastVerifiedAt: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Use a valid date"),
    adminNotes: z.string().trim().max(2000),
    isActive: z.boolean(),
    motorcycleId: id.or(z.literal("")),
    changeNote: z.string().trim().max(300),
  })
  .superRefine((v, ctx) => {
    if (v.mrpConfirmed && !(v.referenceMrp && v.referenceMrp > 0)) {
      ctx.addIssue({ code: "custom", path: ["mrpConfirmed"], message: "Enter the reference MRP before confirming it" });
    }
    if (v.status === "OFFICIALLY_VERIFIED") {
      if (v.sourceType === "OFFICIAL_WEBSITE") {
        if (!isOfficialSourceUrl(v.sourceUrl)) ctx.addIssue({ code: "custom", path: ["sourceUrl"], message: OFFICIAL_URL_MSG });
      } else if (v.sourceType === "MANUFACTURER_CONFIRMATION") {
        if (!v.sourceRef && !v.changeNote) ctx.addIssue({ code: "custom", path: ["sourceRef"], message: CONFIRMATION_NOTE_MSG });
      } else {
        ctx.addIssue({
          code: "custom",
          path: ["sourceType"],
          message: "Officially verified needs source type Official website (with URL) or Manufacturer confirmation (with a note)",
        });
      }
    }
  });

export type FitmentInput = z.infer<typeof fitmentSchema>;

/** Defaults for a new record (manual entry, awaiting verification). */
export const EMPTY_FITMENT: FitmentInput = {
  manufacturerId: "",
  modelName: "",
  variant: "",
  yearLabel: "",
  referenceMrp: null,
  mrpConfirmed: false,
  status: "NEEDS_VERIFICATION",
  sourceType: "MANUAL",
  sourceRef: "",
  sourceUrl: "",
  lastVerifiedAt: "",
  adminNotes: "",
  isActive: true,
  motorcycleId: "",
  changeNote: "",
};

// ─────────────────────────────── List / export filters (searchParams)

export const PRICE_STATES = ["none", "unapproved", "approved"] as const;
export const LISTING_STATES = ["published", "draft", "none"] as const;
export const SORT_KEYS = ["manufacturer", "model", "year", "updated"] as const;

export const fitmentFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  mfr: id.optional(),
  status: fitmentStatusSchema.optional(),
  source: fitmentSourceTypeSchema.optional(),
  price: z.enum(PRICE_STATES).optional(),
  /** ECU generation status */
  gen: z.enum(ECU_GENERATION_STATUSES).optional(),
  /** listing product state: published / draft (any unpublished listing) / none (no listing yet) */
  listing: z.enum(LISTING_STATES).optional(),
  /** MRP verification */
  mrp: z.enum(MRP_VERIFICATIONS).optional(),
  dup: z.literal("only").optional(),
  active: z.enum(["yes", "no"]).optional(),
  sort: z.enum(SORT_KEYS).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
});
export type FitmentFilters = z.infer<typeof fitmentFilterSchema>;

/** Lenient parse of URL params: invalid values are dropped instead of failing the whole page. */
export function parseFitmentFilters(get: (k: string) => string | undefined): FitmentFilters {
  const out: Record<string, string> = {};
  for (const k of Object.keys(fitmentFilterSchema.shape) as (keyof FitmentFilters)[]) {
    // control characters (a NUL byte makes Postgres refuse the whole query) are never part of a real filter
    const raw = get(k)?.replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (!raw) continue;
    const r = fitmentFilterSchema.shape[k].safeParse(raw);
    if (r.success && r.data !== undefined) out[k] = r.data;
  }
  return out as FitmentFilters;
}

/** The filter part of a query string (no sort / page), used for "select all matching" and export links. */
export function filtersToQuery(f: FitmentFilters): string {
  return new URLSearchParams(Object.entries(f).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")).toString();
}

// ─────────────────────────────── Bulk actions
// A bulk action targets either explicit `ids` (rows ticked on the page) or `match`: every record matching the
// list filters. `match.expected` is the count the admin confirmed; the server refuses if the count has changed.

export const bulkMatchSchema = z.object({
  filters: fitmentFilterSchema,
  expected: z.number().int().min(1).max(BULK_MAX, `At most ${BULK_MAX} records at a time — narrow the filters`),
});
export type BulkMatch = z.infer<typeof bulkMatchSchema>;

const target = {
  ids: z.array(id).max(BULK_MAX, `Select at most ${BULK_MAX} records at a time`).optional(),
  match: bulkMatchSchema.optional(),
};
export type BulkTarget = { ids?: string[]; match?: BulkMatch };

function refineTarget(v: BulkTarget, ctx: z.RefinementCtx) {
  const hasIds = !!v.ids && v.ids.length > 0;
  if (hasIds === !!v.match) ctx.addIssue({ code: "custom", path: ["ids"], message: hasIds ? "Choose either selected rows or all matching rows, not both" : "Select at least one record" });
}

const note = z.string().trim().max(500).optional();

export const bulkStatusSchema = z
  .object({
    ...target,
    status: fitmentStatusSchema,
    /** Only for OFFICIALLY_VERIFIED: how it was verified. */
    proof: z.enum(["OFFICIAL_WEBSITE", "MANUFACTURER_CONFIRMATION"]).optional(),
    sourceUrl: z.string().trim().max(500).optional(),
    note,
  })
  .superRefine((v, ctx) => {
    refineTarget(v, ctx);
    if (v.status !== "OFFICIALLY_VERIFIED") return;
    if (v.proof === "OFFICIAL_WEBSITE") {
      if (!isOfficialSourceUrl(v.sourceUrl)) ctx.addIssue({ code: "custom", path: ["sourceUrl"], message: OFFICIAL_URL_MSG });
    } else if (v.proof === "MANUFACTURER_CONFIRMATION") {
      if (!v.note) ctx.addIssue({ code: "custom", path: ["note"], message: CONFIRMATION_NOTE_MSG });
    } else {
      ctx.addIssue({ code: "custom", path: ["proof"], message: "Choose how the records were verified" });
    }
  });
export type BulkStatusInput = z.infer<typeof bulkStatusSchema>;

/** Bulk ECU generation: the same evidence rule as the single-record editor; `note` becomes the generation notes. */
export const bulkGenerationSchema = z
  .object({ ...target, generationStatus: z.enum(ECU_GENERATION_STATUSES), sourceUrls: urlList, note: z.string().trim().max(2000) })
  .superRefine((v, ctx) => {
    refineTarget(v, ctx);
    for (const i of generationEvidenceIssues({ status: v.generationStatus, sourceUrls: v.sourceUrls, notes: v.note })) {
      ctx.addIssue({ code: "custom", path: [i.path === "notes" ? "note" : i.path], message: i.message });
    }
  });
export type BulkGenerationInput = z.infer<typeof bulkGenerationSchema>;

export const bulkPriceSchema = z
  .object({
    ...target,
    /** null clears the Onespot price (and its approval). */
    price: money.min(1, "Must be at least ₹1").max(10_000_000).nullable(),
    approve: z.boolean(),
    note,
  })
  .superRefine((v, ctx) => {
    refineTarget(v, ctx);
    if (v.approve && v.price === null) ctx.addIssue({ code: "custom", path: ["approve"], message: "Set an Onespot price before approving it" });
  });
export type BulkPriceInput = z.infer<typeof bulkPriceSchema>;

export const bulkApproveSchema = z.object({ ...target, approved: z.boolean(), note }).superRefine(refineTarget);
export type BulkApproveInput = z.infer<typeof bulkApproveSchema>;

export const bulkActiveSchema = z.object({ ...target, isActive: z.boolean(), note }).superRefine(refineTarget);
export type BulkActiveInput = z.infer<typeof bulkActiveSchema>;

export const bulkPublishSchema = z.object({ ...target, publish: z.boolean(), note }).superRefine(refineTarget);
export type BulkPublishInput = z.infer<typeof bulkPublishSchema>;

// ─────────────────────────────── Manufacturers & CSV

export const manufacturerSchema = z.object({ name: z.string().trim().min(2, "Enter the manufacturer name").max(80) });
export type ManufacturerInput = z.infer<typeof manufacturerSchema>;

/** Server actions accept 1 MB bodies, so the CSV stays below that with room for the rest of the request. */
export const MAX_CSV_BYTES = 900 * 1024;
const CSV_TOO_LARGE = "The CSV is too large (900 KB max). Split it into smaller files.";

export const csvImportSchema = z.object({
  csv: z
    .string()
    .min(1, "Paste CSV text or choose a file")
    .max(MAX_CSV_BYTES, CSV_TOO_LARGE)
    .refine((s) => new TextEncoder().encode(s).length <= MAX_CSV_BYTES, CSV_TOO_LARGE),
  /** import rows even when the database record changed after the export */
  overwriteNewer: z.boolean().default(false),
});
