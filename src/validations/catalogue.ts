import { z } from "zod";
import { getSourceDef, isSourceKey, SOURCE_KEYS } from "@/services/admin/catalogue/sources";
import { SOURCE_KEY } from "@/services/admin/catalogue/types";
import { MAX_MONEY } from "./admin";

const id = z.string().trim().min(1).max(64);
const money = z.number().int().min(0).max(MAX_MONEY);

export const idListSchema = z.array(id).min(1, "Select at least one item").max(500);

export const resolveDuplicateSchema = z.object({ stagedId: id, action: z.enum(["link", "import_as_new", "skip"]) });

export const uploadImagesSchema = z.object({ productIds: z.union([z.literal("all"), z.array(id).min(1).max(500)]) });

export const setPriceSchema = z.object({
  productId: id,
  price: money.optional(),
  compareAtPrice: money.nullable().optional(),
  purchaseCost: money.nullable().optional(),
  gstRatePercent: z.number().int().min(0).max(100).nullable().optional(),
  priceApproved: z.boolean().optional(),
  variants: z.array(z.object({ id, price: money, compareAtPrice: money.nullable().optional() })).max(200).optional(),
});

export const useSourcePriceSchema = z.object({ productId: id });

export const setFitmentVerifiedSchema = z.object({ compatibilityId: id, verified: z.boolean() });

/** A registered manufacturer. The extract file is looked up from this key, never sent by the browser. */
export const sourceKeySchema = z.enum(SOURCE_KEYS, "Unknown manufacturer catalogue").default(SOURCE_KEY);

/** ?source= of the admin page; anything unknown falls back to the default manufacturer. */
export const sourceFromParam = (v: string | undefined) => (isSourceKey(v) ? v : SOURCE_KEY);

/** Shortest text that can say who gave the permission, when and how. Same length as for the PowerTRONIC photos. */
export const PERMISSION_NOTE_MIN = 10;
export const PERMISSION_NOTE_MSG = `Describe the permission evidence (who granted it, when, how) in at least ${PERMISSION_NOTE_MIN} characters`;

export const updateAuthorizationSchema = z
  .object({
    sourceKey: sourceKeySchema,
    imagesAuthorized: z.boolean().optional(),
    descriptionsAuthorized: z.boolean().optional(),
    note: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((v) => v.imagesAuthorized !== undefined || v.descriptionsAuthorized !== undefined || v.note !== undefined, "Nothing to change")
  .superRefine((v, ctx) => {
    // Race Dynamics: every change of a permission needs its own written evidence
    const changes = v.imagesAuthorized !== undefined || v.descriptionsAuthorized !== undefined;
    if (changes && getSourceDef(v.sourceKey).kind === "ECU" && (v.note ?? "").length < PERMISSION_NOTE_MIN) {
      ctx.addIssue({ code: "custom", path: ["note"], message: PERMISSION_NOTE_MSG });
    }
  });

export const exportQuerySchema = z.object({
  format: z.enum(["csv", "json"]).default("csv"),
  scope: z.enum(["staged", "products"]).default("staged"),
  source: sourceKeySchema,
  status: z
    .enum(["DISCOVERED", "EXTRACTED", "NEEDS_REVIEW", "IMAGE_PERMISSION_PENDING", "READY_TO_IMPORT", "IMPORTED", "PUBLISHED", "FAILED", "ARCHIVED"])
    .optional(),
});

export type SetPriceInput = z.infer<typeof setPriceSchema>;
export type UpdateAuthorizationInput = z.input<typeof updateAuthorizationSchema>;
