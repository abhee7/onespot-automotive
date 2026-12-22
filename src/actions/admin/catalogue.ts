"use server";

import path from "node:path";
import { db } from "@/lib/db";
import { audit, reportError } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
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
import { limited, listingRefusal, unconfirmed } from "./checks";
import { fail, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const PATHS = ["/admin/catalogue", "/admin/products", "/admin/fuelx", "/admin/powertronic"];

function done() {
  revalidateAdmin(...PATHS);
}

/** Reads the extract file registered for this manufacturer; the browser only names the manufacturer. */
export async function syncAction(sourceKey?: SourceKey): Promise<AdminResult<SyncResult>> {
  const user = await requirePermission("catalogue.edit");
  const parsed = sourceKeySchema.safeParse(sourceKey);
  if (!parsed.success) return zodFail(parsed.error);
  const busy = await limited(user, "import");
  if (busy) return busy;
  try {
    const data = await syncFromExtract(db, path.join(process.cwd(), "data", path.basename(getSourceDef(parsed.data).file)), user.id, parsed.data);
    await audit({ action: "CATALOGUE_SYNC", actor: user, entity: "CatalogueSource", entityId: parsed.data, summary: `Synced ${parsed.data}`, data: { total: data.total, created: data.created, updated: data.updated } });
    done();
    return { ok: true, data };
  } catch (e) {
    return fail(`Sync failed. ${await reportError("syncAction", e)}`);
  }
}

export async function importSelectedAction(stagedIds: string[]): Promise<AdminResult<ImportResult>> {
  const user = await requirePermission("catalogue.edit");
  const parsed = idListSchema.safeParse(stagedIds);
  if (!parsed.success) return zodFail(parsed.error);
  const busy = await limited(user, parsed.data.length > 1 ? "import" : "bulk");
  if (busy) return busy;
  const data = await importSelected(db, parsed.data, user.id);
  await audit({ action: "CATALOGUE_IMPORT", actor: user, summary: `Imported ${parsed.data.length} staged product(s)`, data: { selected: parsed.data.length } });
  done();
  return { ok: true, data };
}

export async function importAllReadyAction(sourceKey?: SourceKey): Promise<AdminResult<ImportResult>> {
  const user = await requirePermission("catalogue.edit");
  const parsed = sourceKeySchema.safeParse(sourceKey);
  if (!parsed.success) return zodFail(parsed.error);
  const busy = await limited(user, "import");
  if (busy) return busy;
  const data = await importAllReady(db, user.id, parsed.data);
  await audit({ action: "CATALOGUE_IMPORT", actor: user, entity: "CatalogueSource", entityId: parsed.data, summary: `Imported every ready product of ${parsed.data}` });
  done();
  return { ok: true, data };
}

export async function resolveDuplicateAction(stagedId: string, action: "link" | "import_as_new" | "skip"): Promise<AdminResult<{ message: string }>> {
  const user = await requirePermission("catalogue.edit");
  const parsed = resolveDuplicateSchema.safeParse({ stagedId, action });
  if (!parsed.success) return zodFail(parsed.error);
  const r = await resolveDuplicate(db, parsed.data.stagedId, parsed.data.action, user.id);
  if (!r.ok) return fail(r.error);
  await audit({ action: "CATALOGUE_DUPLICATE", actor: user, entity: "SourceProduct", entityId: parsed.data.stagedId, summary: `Duplicate resolved: ${parsed.data.action}` });
  done();
  return { ok: true, data: { message: r.message } };
}

export type UploadImagesData = { batchId: string; attempted: number; uploaded: number; reused: number; failed: number; pendingPermission: number };

/**
 * `reused` rows share a photo that is already stored; `pendingPermission` rows were not uploaded at all.
 * Photos of PowerTRONIC and FuelX listings are an approver's decision: for anyone else "all" leaves them out.
 */
export async function uploadImagesAction(productIds: string[] | "all"): Promise<AdminResult<UploadImagesData>> {
  const user = await requirePermission("catalogue.edit");
  const parsed = uploadImagesSchema.safeParse({ productIds });
  if (!parsed.success) return zodFail(parsed.error);
  let ids = parsed.data.productIds;
  if (ids !== "all") {
    const refused = await listingRefusal(user, { in: ids }, "upload the photos of");
    if (refused) return refused;
  } else if (!can(user.role, "catalogue.approve")) {
    const rows = await db.product.findMany({
      where: { powertronicListing: { is: null }, performanceFitments: { none: {} }, sourceRecord: { is: { source: { imagesAuthorized: true } } }, images: { some: { permission: "AUTHORIZED" } } },
      select: { id: true },
      take: 500,
    });
    if (!rows.length) return fail("There are no authorised photos waiting to be uploaded.");
    ids = rows.map((r) => r.id);
  }
  const busy = await limited(user, "bulk");
  if (busy) return busy;
  const r = await uploadAuthorizedImages(db, ids, user.id);
  if (!r.ok) return fail(r.error);
  await audit({ action: "CATALOGUE_IMAGES", actor: user, summary: `Uploaded ${r.uploaded} authorised photo(s)`, data: { uploaded: r.uploaded, failed: r.failed } });
  done();
  return { ok: true, data: { batchId: r.batchId, attempted: r.attempted, uploaded: r.uploaded, reused: r.reused, failed: r.failed, pendingPermission: r.pendingPermission } };
}

/**
 * Bulk: approve the supplier's published price as the Onespot selling price (an approver's pricing decision).
 * Skips already-approved products and any product with a manually set price; every change is logged.
 */
export async function approveSourcePricesAction(productIds: string[]): Promise<AdminResult<BulkApproveResult>> {
  const user = await requirePermission("catalogue.approve");
  const parsed = idListSchema.safeParse(productIds);
  if (!parsed.success) return zodFail(parsed.error);
  const confirm = await unconfirmed();
  if (confirm) return confirm;
  const busy = await limited(user, "bulk");
  if (busy) return busy;
  try {
    const data = await approveSourcePrices(parsed.data, user.id, db);
    await audit({ action: "PRICE_APPROVE_BULK", actor: user, summary: `Approved the source price of ${data.approved} product(s)`, data: { approved: data.approved, skipped: data.skipped.length } });
    done();
    revalidateStore();
    return { ok: true, data };
  } catch (e) {
    await reportError("approveSourcePricesAction", e);
    return fail("Could not approve prices. No other products were affected.");
  }
}

export async function publishAction(productIds: string[]): Promise<AdminResult<PublishResult>> {
  const user = await requirePermission("products.publish");
  const parsed = idListSchema.safeParse(productIds);
  if (!parsed.success) return zodFail(parsed.error);
  const refused = await listingRefusal(user, { in: parsed.data }, "publish", "fuelx");
  if (refused) return refused;
  if (parsed.data.length > 1) {
    const confirm = await unconfirmed();
    if (confirm) return confirm;
    const busy = await limited(user, "bulk");
    if (busy) return busy;
  }
  const data = await publishProducts(db, parsed.data, user.id);
  await audit({ action: "PRODUCT_PUBLISH", actor: user, entity: "Product", entityId: parsed.data.length === 1 ? parsed.data[0] : null, summary: `Published ${data.published} product(s)`, data: { published: data.published, blocked: data.blocked.length } });
  done();
  revalidateStore();
  return { ok: true, data };
}

async function lifecycle(productIds: string[], kind: "unpublish" | "archive"): Promise<AdminResult<{ count: number }>> {
  const user = await requirePermission("products.publish");
  const parsed = idListSchema.safeParse(productIds);
  if (!parsed.success) return zodFail(parsed.error);
  const refused = await listingRefusal(user, { in: parsed.data }, kind, "fuelx");
  if (refused) return refused;
  if (parsed.data.length > 1) {
    const busy = await limited(user, "bulk");
    if (busy) return busy;
  }
  const r = await (kind === "unpublish" ? unpublishProducts : archiveProducts)(db, parsed.data, user.id);
  await audit({ action: kind === "unpublish" ? "PRODUCT_UNPUBLISH" : "PRODUCT_ARCHIVE", actor: user, entity: "Product", entityId: parsed.data.length === 1 ? parsed.data[0] : null, summary: `${kind === "unpublish" ? "Unpublished" : "Archived"} ${r.count} product(s)` });
  done();
  revalidateStore();
  return { ok: true, data: { count: r.count } };
}

export async function unpublishAction(productIds: string[]): Promise<AdminResult<{ count: number }>> {
  return lifecycle(productIds, "unpublish");
}

export async function archiveAction(productIds: string[]): Promise<AdminResult<{ count: number }>> {
  return lifecycle(productIds, "archive");
}

/**
 * Without catalogue.approve a person can set prices but not approve them or see the purchase cost: any change of theirs
 * withdraws the approval (`approvalRemoved` says so).
 */
export async function setPriceAction(input: SetPriceInput): Promise<AdminResult<{ changes: number; approvalRemoved: boolean }>> {
  const user = await requirePermission("products.price");
  const parsed = setPriceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { productId, ...rest } = parsed.data;
  // the price of a motorcycle-specific ECU listing is an owner decision, also on this screen
  const fitment = await db.performanceFitment.findFirst({ where: { listingProductId: productId }, select: { id: true } });
  if (fitment && !can(user.role, "catalogue.approve")) return fail("Only an admin can change the price of a PowerTRONIC or FuelX listing.");
  const r = await setOnespotPrice(productId, rest, user.id, db, {
    canApprove: can(user.role, "catalogue.approve"),
    onChange: (tx, c) =>
      audit(
        {
          action: "PRICE_CHANGE",
          actor: user,
          entity: "Product",
          entityId: productId,
          summary: "Price changed on the Products screen",
          data: { priceFrom: c.before.price, priceTo: c.after.price, approvedFrom: c.before.priceApproved, approvedTo: c.after.priceApproved, variants: c.variants, costChanged: c.before.purchaseCost !== c.after.purchaseCost },
        },
        tx,
      ),
  });
  if (!r.ok) return fail(r.error);
  if (fitment) await db.$transaction((tx) => enforcePublishRules(tx, [fitment.id], { userId: user.id, note: "price changed on the Products screen" }));
  done();
  revalidateStore();
  return { ok: true, data: { changes: r.changes, approvalRemoved: !!r.approvalRemoved } };
}

/** Copies the source price as a starting point; the approval is always withdrawn. */
export async function useSourcePriceAction(productId: string): Promise<AdminResult<{ changes: number }>> {
  const user = await requirePermission("products.price");
  const parsed = useSourcePriceSchema.safeParse({ productId });
  if (!parsed.success) return zodFail(parsed.error);
  const r = await applySourcePriceAsStart(parsed.data.productId, user.id, db);
  if (!r.ok) return fail(r.error);
  await audit({ action: "PRICE_CHANGE", actor: user, entity: "Product", entityId: parsed.data.productId, summary: "Source price copied as a starting point (not approved)", data: { changes: r.changes } });
  done();
  revalidateStore();
  return { ok: true, data: { changes: r.changes } };
}

export async function setFitmentVerifiedAction(compatibilityId: string, verified: boolean): Promise<AdminResult<{ message: string }>> {
  // verifying a fitment is a sign-off, like approving a price
  const user = await requirePermission("catalogue.approve");
  const parsed = setFitmentVerifiedSchema.safeParse({ compatibilityId, verified });
  if (!parsed.success) return zodFail(parsed.error);
  const r = await setFitmentVerified(db, parsed.data.compatibilityId, parsed.data.verified, user.id);
  if (!r.ok) return fail(r.error);
  await audit({ action: "FITMENT_VERIFIED", actor: user, entity: "Compatibility", entityId: parsed.data.compatibilityId, summary: `Fitment marked ${parsed.data.verified ? "verified" : "not verified"}` });
  done();
  revalidateStore();
  return { ok: true, data: { message: r.message } };
}

/** For Race Dynamics the image switch covers the FuelX photos only, and a note is required. */
export async function updateAuthorizationAction(input: UpdateAuthorizationInput): Promise<AdminResult<{ message: string }>> {
  const user = await requirePermission("catalogue.approve");
  const parsed = updateAuthorizationSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const r = await updateAuthorization(db, parsed.data, user.id);
  if (!r.ok) return fail(r.error);
  await audit({
    action: "CATALOGUE_AUTHORIZATION",
    actor: user,
    entity: "CatalogueSource",
    entityId: parsed.data.sourceKey,
    summary: `Permissions of ${parsed.data.sourceKey} changed`,
    data: { imagesAuthorized: parsed.data.imagesAuthorized ?? null, descriptionsAuthorized: parsed.data.descriptionsAuthorized ?? null },
  });
  done();
  return { ok: true, data: { message: r.message } };
}
