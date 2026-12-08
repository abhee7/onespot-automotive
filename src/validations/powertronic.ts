// Validation for the admin "Race Dynamics → PowerTRONIC compatibility" screens.
// Shared by client forms (zodResolver) and server actions — keep it free of server-only imports.
import { z } from "zod";
import { FITMENT_SOURCE_TYPES, FITMENT_STATUSES } from "@/lib/powertronic/constants";
import { parseYearLabel } from "@/lib/powertronic/years";

const id = z.string().trim().min(1).max(64);
const ids = z.array(id).min(1, "Select at least one record").max(1000, "Select at most 1000 records at a time");
const money = z.number({ error: "Enter a whole number of rupees" }).int("Whole rupees only");

export const fitmentStatusSchema = z.enum(FITMENT_STATUSES);
export const fitmentSourceTypeSchema = z.enum(FITMENT_SOURCE_TYPES);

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

const OFFICIAL_URL_MSG = "Officially verified needs an official source URL on racedynamics.com or powertronicecu.com";
const CONFIRMATION_NOTE_MSG = "Describe the manufacturer confirmation (who, when, how) in the source reference or a note";

// ─────────────────────────────── Single record form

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
    ecuVersion: z.string().trim().max(120),
    referenceMrp: money.min(0, "Cannot be negative").max(10_000_000).nullable(),
    mrpConfirmed: z.boolean(),
    onespotPrice: money.min(1, "Must be at least ₹1").max(10_000_000).nullable(),
    priceApproved: z.boolean(),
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
    if (v.priceApproved && !(v.onespotPrice && v.onespotPrice > 0)) {
      ctx.addIssue({ code: "custom", path: ["priceApproved"], message: "Set an Onespot price before approving it" });
    }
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
  ecuVersion: "",
  referenceMrp: null,
  mrpConfirmed: false,
  onespotPrice: null,
  priceApproved: false,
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

// ─────────────────────────────── Bulk actions

export const bulkStatusSchema = z
  .object({
    ids,
    status: fitmentStatusSchema,
    /** Only for OFFICIALLY_VERIFIED: how it was verified. */
    proof: z.enum(["OFFICIAL_WEBSITE", "MANUFACTURER_CONFIRMATION"]).optional(),
    sourceUrl: z.string().trim().max(500).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((v, ctx) => {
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

export const bulkPriceSchema = z.object({
  ids,
  /** null clears the Onespot price (and its approval). */
  price: money.min(1, "Must be at least ₹1").max(10_000_000).nullable(),
  approve: z.boolean(),
  note: z.string().trim().max(500).optional(),
});
export type BulkPriceInput = z.infer<typeof bulkPriceSchema>;

export const bulkApproveSchema = z.object({ ids, approved: z.boolean(), note: z.string().trim().max(500).optional() });
export type BulkApproveInput = z.infer<typeof bulkApproveSchema>;

export const bulkActiveSchema = z.object({ ids, isActive: z.boolean(), note: z.string().trim().max(500).optional() });
export type BulkActiveInput = z.infer<typeof bulkActiveSchema>;

// ─────────────────────────────── Manufacturers & CSV

export const manufacturerSchema = z.object({ name: z.string().trim().min(2, "Enter the manufacturer name").max(80) });
export type ManufacturerInput = z.infer<typeof manufacturerSchema>;

export const csvImportSchema = z.object({
  csv: z
    .string()
    .min(1, "Paste CSV text or choose a file")
    .max(5_000_000, "The CSV is too large (5 MB max)"),
});

// ─────────────────────────────── List / export filters (searchParams)

export const PRICE_STATES = ["none", "unapproved", "approved"] as const;
export const SORT_KEYS = ["manufacturer", "model", "year", "updated"] as const;

export const fitmentFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  mfr: id.optional(),
  status: fitmentStatusSchema.optional(),
  source: fitmentSourceTypeSchema.optional(),
  price: z.enum(PRICE_STATES).optional(),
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
    const raw = get(k);
    if (!raw) continue;
    const r = fitmentFilterSchema.shape[k].safeParse(raw);
    if (r.success && r.data !== undefined) out[k] = r.data;
  }
  return out as FitmentFilters;
}
