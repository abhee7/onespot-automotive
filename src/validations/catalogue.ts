import { z } from "zod";

const id = z.string().trim().min(1).max(64);
const money = z.number().int().min(0).max(100_000_000);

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

export const updateAuthorizationSchema = z
  .object({
    imagesAuthorized: z.boolean().optional(),
    descriptionsAuthorized: z.boolean().optional(),
    note: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((v) => v.imagesAuthorized !== undefined || v.descriptionsAuthorized !== undefined || v.note !== undefined, "Nothing to change");

export const exportQuerySchema = z.object({
  format: z.enum(["csv", "json"]).default("csv"),
  scope: z.enum(["staged", "products"]).default("staged"),
  status: z
    .enum(["DISCOVERED", "EXTRACTED", "NEEDS_REVIEW", "IMAGE_PERMISSION_PENDING", "READY_TO_IMPORT", "IMPORTED", "PUBLISHED", "FAILED", "ARCHIVED"])
    .optional(),
});

export type SetPriceInput = z.infer<typeof setPriceSchema>;
export type UpdateAuthorizationInput = z.infer<typeof updateAuthorizationSchema>;
