"use server";

import path from "node:path";
import { db } from "@/lib/db";
import { FUELX } from "@/lib/ecu/families";
import { requireRole } from "@/lib/auth/guards";
import { setOnespotPrice, applySourcePriceAsStart, approveSourcePrices, type BulkApproveResult } from "@/services/admin/pricing";
import { enforcePublishRules } from "@/services/admin/powertronic-gate";
import { syncFromExtract, type SyncResult } from "@/services/admin/catalogue/sync";
import { importAllReady, importSelected, type ImportResult } from "@/services/admin/catalogue/import";
import { resolveDuplicate, setFitmentVerified, updateAuthorization } from "@/services/admin/catalogue/review";
import { uploadAuthorizedImages } from "@/services/admin/catalogue/images";
import { getSourceDef, type SourceKey } from "@/services/admin/catalogue/sources";
import { archiveProducts, publishProducts, unpublishProducts, type PublishResult } from "@/services/admin/catalogue/publish";
import {
  idListSchema,
  resolveDuplicateSchema,
  setFitmentVerifiedSchema,
  setPriceSchema,
  sourceKeySchema,
  updateAuthorizationSchema,
  uploadImagesSchema,
  useSourcePriceSchema,
  type SetPriceInput,
  type UpdateAuthorizationInput,
} from "@/validations/catalogue";
import { fail, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const ROLES = ["ADMIN", "STAFF"] as const;
const PATHS = ["/admin/catalogue", "/admin/products", "/admin/fuelx", "/admin/powertronic"];

function done() {
  revalidateAdmin(...PATHS);
}

/**
 * Decisions on a FuelX listing are for an admin, on this screen as on the FuelX screen. Returns the refusal for STAFF when
 * one of the products is a FuelX listing, otherwise null.
 */
async function adminOnlyListing(user: { role: string }, product: { in: string[] } | string, what: string) {
  if (user.role === "ADMIN") return null;
  const hit = await db.performanceFitment.findFirst({ where: { listingProductId: product, productLine: { in: [...FUELX.lines] } }, select: { id: true } });
  return hit ? fail(`Only an admin can ${what} a FuelX listing. Nothing was changed.`) : null;
}

/** Reads the extract file registered for this manufacturer; the browser only names the manufacturer. */
export async function syncAction(sourceKey?: SourceKey): Promise<AdminResult<SyncResult>> {
  const user = await requireRole([...ROLES]);
  const parsed = sourceKeySchema.safeParse(sourceKey);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const data = await syncFromExtract(db, path.join(process.cwd(), "data", path.basename(getSourceDef(parsed.data).file)), user.id, parsed.data);
    done();
    return { ok: true, data };
  } catch (e) {
    return fail(`Sync failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
}

export async function importSelectedAction(stagedIds: string[]): Promise<AdminResult<ImportResult>> {
  const user = await requireRole([...ROLES]);
  const parsed = idListSchema.safeParse(stagedIds);
  if (!parsed.success) return zodFail(parsed.error);
  const data = await importSelected(db, parsed.data, user.id);
  done();
  return { ok: true, data };
}

export async function importAllReadyAction(sourceKey?: SourceKey): Promise<AdminResult<ImportResult>> {
  const user = await requireRole([...ROLES]);
  const parsed = sourceKeySchema.safeParse(sourceKey);
  if (!parsed.success) return zodFail(parsed.error);
  const data = await importAllReady(db, user.id, parsed.data);
  done();
  return { ok: true, data };
}

export async function resolveDuplicateAction(stagedId: string, action: "link" | "import_as_new" | "skip"): Promise<AdminResult<{ message: string }>> {
  const user = await requireRole([...ROLES]);
  const parsed = resolveDuplicateSchema.safeParse({ stagedId, action });
  if (!parsed.success) return zodFail(parsed.error);
  const r = await resolveDuplicate(db, parsed.data.stagedId, parsed.data.action, user.id);
  if (!r.ok) return fail(r.error);
  done();
  return { ok: true, data: { message: r.message } };
}

export type UploadImagesData = { batchId: string; attempted: number; uploaded: number; reused: number; failed: number; pendingPermission: number };

/** `reused` rows share a photo that is already stored; `pendingPermission` rows were not uploaded at all. */
export async function uploadImagesAction(productIds: string[] | "all"): Promise<AdminResult<UploadImagesData>> {
  const user = await requireRole([...ROLES]);
  const parsed = uploadImagesSchema.safeParse({ productIds });
  if (!parsed.success) return zodFail(parsed.error);
  const r = await uploadAuthorizedImages(db, parsed.data.productIds, user.id);
  if (!r.ok) return fail(r.error);
  done();
  return { ok: true, data: { batchId: r.batchId, attempted: r.attempted, uploaded: r.uploaded, reused: r.reused, failed: r.failed, pendingPermission: r.pendingPermission } };
}

/**
 * Bulk: approve the supplier's published price as the Onespot selling price (ADMIN only — a pricing decision).
 * Skips already-approved products and any product with a manually set price; every change is logged.
 */
export async function approveSourcePricesAction(productIds: string[]): Promise<AdminResult<BulkApproveResult>> {
  const user = await requireRole(["ADMIN"]);
  const parsed = idListSchema.safeParse(productIds);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const data = await approveSourcePrices(parsed.data, user.id, db);
    done();
    revalidateStore();
    return { ok: true, data };
  } catch (e) {
    console.error("approveSourcePricesAction failed", e);
    return fail("Could not approve prices. No other products were affected.");
  }
}

export async function publishAction(productIds: string[]): Promise<AdminResult<PublishResult>> {
  const user = await requireRole([...ROLES]);
  const parsed = idListSchema.safeParse(productIds);
  if (!parsed.success) return zodFail(parsed.error);
  const refused = await adminOnlyListing(user, { in: parsed.data }, "publish");
  if (refused) return refused;
  const data = await publishProducts(db, parsed.data, user.id);
  done();
  revalidateStore();
  return { ok: true, data };
}

export async function unpublishAction(productIds: string[]): Promise<AdminResult<{ count: number }>> {
  const user = await requireRole([...ROLES]);
  const parsed = idListSchema.safeParse(productIds);
  if (!parsed.success) return zodFail(parsed.error);
  const refused = await adminOnlyListing(user, { in: parsed.data }, "unpublish");
  if (refused) return refused;
  const r = await unpublishProducts(db, parsed.data, user.id);
  done();
  revalidateStore();
  return { ok: true, data: { count: r.count } };
}

export async function archiveAction(productIds: string[]): Promise<AdminResult<{ count: number }>> {
  const user = await requireRole([...ROLES]);
  const parsed = idListSchema.safeParse(productIds);
  if (!parsed.success) return zodFail(parsed.error);
  const refused = await adminOnlyListing(user, { in: parsed.data }, "archive");
  if (refused) return refused;
  const r = await archiveProducts(db, parsed.data, user.id);
  done();
  revalidateStore();
  return { ok: true, data: { count: r.count } };
}

export async function setPriceAction(input: SetPriceInput): Promise<AdminResult<{ changes: number }>> {
  const user = await requireRole([...ROLES]);
  const parsed = setPriceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { productId, ...rest } = parsed.data;
  // the price of a motorcycle-specific ECU listing is an owner decision, also on this screen
  const fitment = await db.performanceFitment.findFirst({ where: { listingProductId: productId }, select: { id: true } });
  if (fitment && user.role !== "ADMIN") return fail("Only an admin can change the price of a PowerTRONIC or FuelX listing.");
  const r = await setOnespotPrice(productId, rest, user.id, db);
  if (!r.ok) return fail(r.error);
  if (fitment) await db.$transaction((tx) => enforcePublishRules(tx, [fitment.id], { userId: user.id, note: "price changed on the Products screen" }));
  done();
  revalidateStore();
  return { ok: true, data: { changes: r.changes } };
}

export async function useSourcePriceAction(productId: string): Promise<AdminResult<{ changes: number }>> {
  const user = await requireRole([...ROLES]);
  const parsed = useSourcePriceSchema.safeParse({ productId });
  if (!parsed.success) return zodFail(parsed.error);

  const r = await applySourcePriceAsStart(parsed.data.productId, user.id, db);
  if (!r.ok) return fail(r.error);
  done();
  return { ok: true, data: { changes: r.changes } };
}

export async function setFitmentVerifiedAction(compatibilityId: string, verified: boolean): Promise<AdminResult<{ message: string }>> {
  const user = await requireRole([...ROLES]);
  const parsed = setFitmentVerifiedSchema.safeParse({ compatibilityId, verified });
  if (!parsed.success) return zodFail(parsed.error);
  const link = user.role === "ADMIN" ? null : await db.compatibility.findUnique({ where: { id: parsed.data.compatibilityId }, select: { productId: true } });
  const refused = link && (await adminOnlyListing(user, link.productId, "verify the motorcycle of"));
  if (refused) return refused;
  const r = await setFitmentVerified(db, parsed.data.compatibilityId, parsed.data.verified, user.id);
  if (!r.ok) return fail(r.error);
  done();
  revalidateStore();
  return { ok: true, data: { message: r.message } };
}

/** ADMIN only. For Race Dynamics the image switch covers the FuelX photos only, and a note is required. */
export async function updateAuthorizationAction(input: UpdateAuthorizationInput): Promise<AdminResult<{ message: string }>> {
  const user = await requireRole(["ADMIN"]);
  const parsed = updateAuthorizationSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const r = await updateAuthorization(db, parsed.data, user.id);
  if (!r.ok) return fail(r.error);
  done();
  return { ok: true, data: { message: r.message } };
}
