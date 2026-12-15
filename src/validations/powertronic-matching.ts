// Validation for the two PowerTRONIC data files applied by src/services/admin/powertronic-listings.ts:
//   data/powertronic-2026-matching.json  — official-site matching per fitment ref (ECU generation, official URL, MRP check)
//   data/powertronic-2026-products.json  — rows extracted from the owner's 2026 PDF price list (page + MRP provenance)
// No server-only imports: shared by the admin, the CLI and tests.
import { z } from "zod";
import { classifyOfficialUrl, isOfficialPage } from "../lib/ecu/evidence";
import { isOfficialPowertronicHost } from "./powertronic-images";

/** Mirrors the Prisma enum EcuGenerationStatus. */
export const ECU_GENERATION_STATUSES = ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS", "NEEDS_MANUFACTURER_CONFIRMATION", "NOT_FOUND_ON_OFFICIAL_SITE"] as const;
export type EcuGenerationStatusValue = (typeof ECU_GENERATION_STATUSES)[number];

/** Generation states that are backed by an official source (need at least one official generationSourceUrl). */
export const PROVEN_GENERATION_STATUSES = ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS"] as const satisfies readonly EcuGenerationStatusValue[];

/** Mirrors the Prisma enum MrpVerification. */
export const MRP_VERIFICATIONS = ["PDF_ONLY", "MATCHES_OFFICIAL", "DIFFERS_FROM_OFFICIAL"] as const;
export type MrpVerificationValue = (typeof MRP_VERIFICATIONS)[number];

/** Mirrors the Prisma enum ImageMatchStatus. */
export const IMAGE_MATCH_STATUSES = ["EXACT_BIKE_PHOTO", "GALLERY_PHOTO", "GENERIC_GENERATION_PHOTO", "IMAGE_NOT_FOUND"] as const;
export type ImageMatchStatusValue = (typeof IMAGE_MATCH_STATUSES)[number];

/** An official link that can support a verified ECU generation: a specific page, and not just a calibration map. */
export const isGenerationProofUrl = (url: string | null | undefined): boolean => isOfficialPage(url?.trim()) && classifyOfficialUrl(url?.trim()) !== "CALIBRATION_MAP";

/** Start of every line the evidence check adds to PerformanceFitment.generationNotes. */
export const EVIDENCE_NOTE_PREFIX = "Evidence check:";
export const appendEvidenceNote = (notes: string | null, line: string): string => (notes?.includes(line) ? notes : [notes, line].filter(Boolean).join("\n"));

/** New notes from a data file, keeping the evidence-check lines already stored. */
export function keepEvidenceNotes(next: string | null, stored: string | null): string | null {
  const kept = (stored ?? "").split("\n").filter((l) => l.startsWith(EVIDENCE_NOTE_PREFIX));
  return kept.reduce<string | null>((n, l) => appendEvidenceNote(n, l), next);
}

export const PT_REF_RE = /^PT-\d{1,4}$/;

const httpsUrl = z
  .string()
  .trim()
  .url()
  .refine((u) => u.startsWith("https://"), "Must be an https URL");
const officialUrl = httpsUrl.refine((u) => isOfficialPowertronicHost(u), "Must be on racedynamics.com or powertronicecu.com");
const inr = z.number().int().min(0).max(10_000_000);
const note = z.string().trim().max(2000);

/** One matching row. Optional keys that are absent leave the stored value unchanged; `null` clears it. */
export const powertronicMatchingRowSchema = z
  .object({
    ref: z.string().trim().regex(PT_REF_RE, 'ref must look like "PT-042"'),
    generationStatus: z.enum(ECU_GENERATION_STATUSES),
    generationSourceUrls: z.array(officialUrl).max(20).default([]),
    generationNotes: note.nullable().optional(),
    officialProductUrl: officialUrl.nullable().optional(),
    mrpVerification: z.enum(MRP_VERIFICATIONS).optional(),
    officialMrp: inr.nullable().optional(),
    discrepancyNotes: note.nullable().optional(),
    imageMatchStatus: z.enum(IMAGE_MATCH_STATUSES).nullable().optional(),
  })
  .superRefine((r, ctx) => {
    if ((PROVEN_GENERATION_STATUSES as readonly string[]).includes(r.generationStatus) && r.generationSourceUrls.length === 0) {
      ctx.addIssue({ code: "custom", path: ["generationSourceUrls"], message: `${r.generationStatus} needs at least one official source URL` });
    }
    if (r.mrpVerification === "DIFFERS_FROM_OFFICIAL" && (r.officialMrp === null || r.officialMrp === undefined)) {
      ctx.addIssue({ code: "custom", path: ["officialMrp"], message: "DIFFERS_FROM_OFFICIAL needs the officialMrp" });
    }
    if (r.mrpVerification === "PDF_ONLY" && r.officialMrp !== null && r.officialMrp !== undefined) {
      ctx.addIssue({ code: "custom", path: ["officialMrp"], message: "PDF_ONLY must not carry an officialMrp" });
    }
  });

export const powertronicMatchingFileSchema = z
  .object({
    checkedAt: z.string().datetime({ offset: true }).optional(),
    rows: z.array(powertronicMatchingRowSchema).max(2000),
  })
  .superRefine((f, ctx) => {
    const seen = new Set<string>();
    f.rows.forEach((r, i) => {
      if (seen.has(r.ref)) ctx.addIssue({ code: "custom", path: ["rows", i, "ref"], message: `Duplicate ref ${r.ref}` });
      seen.add(r.ref);
    });
  });

export type PowertronicMatchingRow = z.infer<typeof powertronicMatchingRowSchema>;
export type PowertronicMatchingFile = z.infer<typeof powertronicMatchingFileSchema>;

/**
 * Rows of the 2026 PDF extraction. Only the provenance keys are validated; other keys are ignored.
 * `manufacturer` / `model` / `yearLabel` are the cells EXACTLY as printed (never trimmed or normalised here).
 */
export const powertronicPdfProductSchema = z.object({
  existingRef: z.string().trim().regex(PT_REF_RE).nullable().optional(),
  pdfPage: z.number().int().min(1).max(500),
  sourcePdf: z.string().trim().min(1).max(300).optional(),
  manufacturer: z.string().min(1).max(200),
  model: z.string().min(1).max(300),
  yearLabel: z.string().min(1).max(100),
  mrp: inr.nullable().optional(),
  currency: z.string().trim().length(3).optional(),
});

export const powertronicPdfProductsFileSchema = z.object({
  sourcePdf: z.string().trim().min(1).max(300).optional(),
  extractedAt: z.string().datetime({ offset: true }),
  products: z.array(powertronicPdfProductSchema).max(2000),
});

export type PowertronicPdfProduct = z.infer<typeof powertronicPdfProductSchema>;
export type PowertronicPdfProductsFile = z.infer<typeof powertronicPdfProductsFileSchema>;

/** Human-readable zod issues (first `max`). */
export function formatZodIssues(error: z.ZodError, max = 20): string[] {
  return error.issues.slice(0, max).map((i) => `${i.path.join(".") || "(file)"}: ${i.message}`);
}
