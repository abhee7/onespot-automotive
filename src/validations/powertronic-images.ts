// Validation for the official Race Dynamics PowerTRONIC image manifest (data/powertronic-images.json) and the
// admin image actions. Shared by client forms, server actions and the CLI — keep it free of server-only imports.
//
// Every manifest image starts as AWAITING_PERMISSION (the spec's IMAGE_PERMISSION_PENDING): republishing rights
// have not been established, so nothing in the manifest is ever shown on the storefront.
import { z } from "zod";

/** The only products a PowerTRONIC image may be attached to. */
export const POWERTRONIC_IMAGE_SKUS = ["RD-POWERTRONIC-ECU", "RD-PT-MAP-SWITCH", "RD-PT-QUICKSHIFTER"] as const;
export type PowertronicImageSku = (typeof POWERTRONIC_IMAGE_SKUS)[number];

/** Mirrors the Prisma enum ProductImageType. */
export const PRODUCT_IMAGE_TYPES = ["PRODUCT", "CONNECTOR_HARNESS", "INSTALLATION", "KIT", "PACKAGING", "GALLERY"] as const;
export type ProductImageTypeValue = (typeof PRODUCT_IMAGE_TYPES)[number];

/** Official hosts for PowerTRONIC images and their source pages (subdomains included). */
export const OFFICIAL_POWERTRONIC_IMAGE_HOSTS = ["racedynamics.com", "powertronicecu.com"] as const;

export const PT_IMAGE_ALT_MAX = 160;
export const PT_PERMISSION_NOTE_MIN = 10;
export const PT_PERMISSION_NOTE_MAX = 1000;

/**
 * True only for https URLs on racedynamics.com / powertronicecu.com or one of their subdomains,
 * without credentials or a non-default port.
 */
export function isOfficialPowertronicHost(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    return OFFICIAL_POWERTRONIC_IMAGE_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

const OFFICIAL_MSG = "Must be an https URL on racedynamics.com or powertronicecu.com (or a subdomain)";
const officialUrl = z.string().trim().min(1).max(2000).refine(isOfficialPowertronicHost, { error: OFFICIAL_MSG });
const dimension = z.number().int().positive().max(20_000);

export const powertronicImageEntrySchema = z.object({
  id: z.string().trim().min(1).max(100),
  productSku: z.enum(POWERTRONIC_IMAGE_SKUS),
  imageType: z.enum(PRODUCT_IMAGE_TYPES),
  imageUrl: officialUrl,
  sourcePageUrl: officialUrl,
  alt: z.string().trim().min(1, "Alt text is required").max(PT_IMAGE_ALT_MAX, `Alt text is at most ${PT_IMAGE_ALT_MAX} characters`),
  galleryPosition: z.number().int().min(0).max(10_000),
  matchesPdfReference: z.boolean(),
  permission: z.literal("AWAITING_PERMISSION", { error: "Every manifest image must start as AWAITING_PERMISSION" }),
  width: dimension.nullish(),
  height: dimension.nullish(),
  notes: z.string().trim().max(2000).nullish(),
});
export type PowertronicImageEntry = z.infer<typeof powertronicImageEntrySchema>;

/** Same image identity rule as the importer: compare normalised URLs (host case, default port, etc.). */
export function normaliseImageUrl(url: string): string {
  try {
    return new URL(url.trim()).href;
  } catch {
    return url.trim();
  }
}

export const powertronicImageManifestSchema = z
  .object({
    generatedAt: z
      .string()
      .trim()
      .min(1)
      .refine((v) => !Number.isNaN(Date.parse(v)), { error: "generatedAt must be an ISO date/time" }),
    images: z.array(powertronicImageEntrySchema).min(1, "The manifest has no images").max(500),
  })
  .superRefine((m, ctx) => {
    const urls = new Map<string, number>();
    const ids = new Map<string, number>();
    m.images.forEach((img, i) => {
      const key = normaliseImageUrl(img.imageUrl);
      const prevUrl = urls.get(key);
      if (prevUrl !== undefined) ctx.addIssue({ code: "custom", path: ["images", i, "imageUrl"], message: `Duplicate imageUrl (same as images[${prevUrl}])` });
      else urls.set(key, i);
      const prevId = ids.get(img.id);
      if (prevId !== undefined) ctx.addIssue({ code: "custom", path: ["images", i, "id"], message: `Duplicate id "${img.id}" (same as images[${prevId}])` });
      else ids.set(img.id, i);
    });
  });
export type PowertronicImageManifest = z.infer<typeof powertronicImageManifestSchema>;

/** Flattens zod issues into one readable message ("images.3.imageUrl: …; …"). */
export function formatManifestIssues(error: z.ZodError, max = 10): string {
  const lines = error.issues.slice(0, max).map((i) => `${i.path.length ? i.path.join(".") : "manifest"}: ${i.message}`);
  if (error.issues.length > max) lines.push(`…and ${error.issues.length - max} more`);
  return lines.join("; ");
}

export function parsePowertronicImageManifest(input: unknown): { ok: true; data: PowertronicImageManifest } | { ok: false; error: string } {
  const r = powertronicImageManifestSchema.safeParse(input);
  return r.success ? { ok: true, data: r.data } : { ok: false, error: `Invalid image manifest — ${formatManifestIssues(r.error)}` };
}

// ─────────────────────────────── Admin actions

/** AUTHORIZED needs written evidence (≥ 10 characters); revoking back to AWAITING_PERMISSION may have a short reason. */
export const ptImagePermissionSchema = z
  .object({
    permission: z.enum(["AUTHORIZED", "AWAITING_PERMISSION"]),
    note: z.string().trim().max(PT_PERMISSION_NOTE_MAX, `The note is at most ${PT_PERMISSION_NOTE_MAX} characters`),
  })
  .superRefine((v, ctx) => {
    if (v.permission === "AUTHORIZED" && v.note.length < PT_PERMISSION_NOTE_MIN) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: `Describe the permission evidence (who granted it, when, how) in at least ${PT_PERMISSION_NOTE_MIN} characters`,
      });
    }
  });
export type PtImagePermissionInput = z.infer<typeof ptImagePermissionSchema>;

export const ptImageMetaSchema = z.object({
  alt: z.string().trim().min(1, "Alt text is required").max(PT_IMAGE_ALT_MAX, `Alt text is at most ${PT_IMAGE_ALT_MAX} characters`).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  imageType: z.enum(PRODUCT_IMAGE_TYPES).nullable().optional(),
});
export type PtImageMetaInput = z.infer<typeof ptImageMetaSchema>;
