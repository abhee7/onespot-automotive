"use server";

// Server actions for Admin > ECU & Fuel Management > FuelX, plus evidence and duplicate review for both families.
// Roles:
// - ADMIN + STAFF: add and edit records, add evidence, prepare a draft listing, change a status that is not a verification.
// - ADMIN only: price, approval, publish, archive, bulk changes, duplicate review, photo upload. The service refuses
//   STAFF as well when a status change sets or removes "Officially verified".
// The photo permission itself is updateAuthorizationAction in ./catalogue (ADMIN only, note required).
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { FUELX } from "@/lib/ecu/families";
import { requireRole } from "@/lib/auth/guards";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { uploadAuthorizedImages } from "@/services/admin/catalogue/images";
import {
  addEvidence,
  bulkFuelx,
  createFuelxListing,
  listingsToUpload,
  reviewDuplicate,
  saveFuelxRecord,
  setFuelxApproval,
  setFuelxArchived,
  setFuelxPrice,
  setFuelxPublished,
  setFuelxStatus,
  type Changed,
  type Fail,
  type FuelxBulkResult,
} from "@/services/admin/fuelx";
import type { AutoUnpublished } from "@/services/admin/powertronic-gate";
import {
  duplicateReviewSchema,
  ECU_GROUPS,
  evidenceSchema,
  fuelxArchiveSchema,
  fuelxBulkSchema,
  fuelxLineSchema,
  fuelxRecordSchema,
  fuelxStatusSchema,
  type DuplicateReviewInput,
  type EcuGroup,
  type EvidenceInput,
  type FuelxArchiveInput,
  type FuelxBulkInput,
  type FuelxRecordInput,
  type FuelxStatusInput,
} from "@/validations/fuelx";
import { listingApprovalSchema, listingPriceSchema, listingPublishSchema, type ListingApprovalInput, type ListingPriceInput, type ListingPublishInput } from "@/validations/powertronic";
import type { UploadImagesData } from "./catalogue";
import { fail, invalidId, validId, zodFail, type AdminResult } from "./result";

const EDITORS = ["ADMIN", "STAFF"] as const;
const ADMIN_ONLY = ["ADMIN"] as const;

export type ChangeData = { changes: number; autoUnpublished: AutoUnpublished[] };
type ChangeResult = AdminResult<ChangeData> & { reasons?: string[] };

function revalidateEcu() {
  revalidatePath("/admin/fuelx", "layout");
  revalidatePath("/admin/powertronic", "layout");
  revalidatePath("/admin/products", "layout");
  revalidatePath(FUELX.listPath);
  revalidatePath(POWERTRONIC.listPath);
  revalidatePath("/shop-by-bike", "layout");
  revalidatePath("/products", "layout");
}

/** Runs a service call; a technical error is logged and reported without details. */
async function attempt(what: string, fn: () => Promise<Changed | Fail>): Promise<ChangeResult> {
  try {
    const r = await fn();
    if (!r.ok) return { ...fail(r.error, r.fieldErrors), ...(r.reasons ? { reasons: r.reasons } : {}) };
    if (r.changes) revalidateEcu();
    return { ok: true, data: { changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    console.error(`FuelX: ${what} failed`, e);
    return fail(`Could not ${what}. Nothing was changed.`);
  }
}

export async function saveFuelxRecordAction(id: string | null, input: FuelxRecordInput): Promise<AdminResult<ChangeData & { id: string; listingTextKept: boolean }> & { duplicateId?: string }> {
  const user = await requireRole([...EDITORS]);
  if (id !== null && !validId(id)) return invalidId();
  const parsed = fuelxRecordSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await saveFuelxRecord(db, id, parsed.data, user);
    if (!r.ok) return { ...fail(r.error, r.fieldErrors), duplicateId: r.duplicateId };
    if (r.changes) revalidateEcu();
    return { ok: true, data: { id: r.id, changes: r.changes, listingTextKept: r.listingTextKept, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    console.error("saveFuelxRecordAction failed", e);
    return fail("Could not save the record. Nothing was changed.");
  }
}

/** `group` is the screen that asks: FuelX evidence can only be added to FuelX records, and PowerTRONIC to PowerTRONIC. */
export async function addEvidenceAction(group: EcuGroup, fitmentId: string, input: EvidenceInput): Promise<AdminResult> {
  const user = await requireRole([...EDITORS]);
  if (!validId(fitmentId) || !ECU_GROUPS.includes(group)) return invalidId();
  const parsed = evidenceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await addEvidence(db, fitmentId, group, parsed.data, user);
    if (!r.ok) return fail(r.error, r.fieldErrors);
    revalidateEcu();
    return { ok: true };
  } catch (e) {
    console.error("addEvidenceAction failed", e);
    return fail("Could not save the evidence. Nothing was changed.");
  }
}

/** STAFF may prepare a record; only an admin can set or remove "Officially verified" (checked in the service). */
export async function setFuelxStatusAction(id: string, input: FuelxStatusInput): Promise<ChangeResult> {
  const user = await requireRole([...EDITORS]);
  if (!validId(id)) return invalidId();
  const parsed = fuelxStatusSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  return attempt("change the status", () => setFuelxStatus(db, id, parsed.data, user));
}

/** Creates a DRAFT listing without price, approval or photo. */
export async function createFuelxListingAction(id: string): Promise<AdminResult<{ sku: string }>> {
  const user = await requireRole([...EDITORS]);
  if (!validId(id)) return invalidId();
  try {
    const r = await createFuelxListing(db, id, user);
    if (!r.ok) return fail(r.error);
    revalidateEcu();
    return { ok: true, data: { sku: r.sku } };
  } catch (e) {
    console.error("createFuelxListingAction failed", e);
    return fail("Could not create the draft listing. Nothing was changed.");
  }
}

// ─────────────────────────────── ADMIN only

export async function setFuelxPriceAction(id: string, input: ListingPriceInput): Promise<ChangeResult> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(id)) return invalidId();
  const parsed = listingPriceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  return attempt("save the price", () => setFuelxPrice(db, id, parsed.data, user));
}

export async function setFuelxApprovalAction(id: string, input: ListingApprovalInput): Promise<ChangeResult> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(id)) return invalidId();
  const parsed = listingApprovalSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  return attempt("change the price approval", () => setFuelxApproval(db, id, parsed.data, user));
}

export async function setFuelxPublishedAction(id: string, input: ListingPublishInput): Promise<ChangeResult> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(id)) return invalidId();
  const parsed = listingPublishSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  return attempt("change the publish state", () => setFuelxPublished(db, id, parsed.data, user));
}

export async function setFuelxArchivedAction(id: string, input: FuelxArchiveInput): Promise<ChangeResult> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(id)) return invalidId();
  const parsed = fuelxArchiveSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  return attempt(parsed.data.archived ? "archive the record" : "show the record", () => setFuelxArchived(db, id, parsed.data, user));
}

export async function bulkFuelxAction(input: FuelxBulkInput): Promise<AdminResult<FuelxBulkResult>> {
  const user = await requireRole([...ADMIN_ONLY]);
  const parsed = fuelxBulkSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await bulkFuelx(db, parsed.data, user);
    if (!r.ok) return fail(r.error);
    if (r.updated) revalidateEcu();
    return { ok: true, data: { updated: r.updated, unchanged: r.unchanged, skipped: r.skipped, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    console.error("bulkFuelxAction failed", e);
    return fail("The bulk change failed and was rolled back. No records were changed.");
  }
}

export async function reviewDuplicateAction(input: DuplicateReviewInput): Promise<ChangeResult> {
  const user = await requireRole([...ADMIN_ONLY]);
  const parsed = duplicateReviewSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  return attempt("save the duplicate review", () => reviewDuplicate(db, parsed.data, user));
}

/** Copies the authorised photos of one FuelX line to Onespot's storage. Photos without permission are never uploaded. */
export async function uploadFuelxImagesAction(line: string): Promise<AdminResult<UploadImagesData>> {
  const user = await requireRole([...ADMIN_ONLY]);
  const parsed = fuelxLineSchema.safeParse(line);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const ids = await listingsToUpload(db, parsed.data);
    if (!ids.length) return fail("No authorised photos are waiting for upload.");
    const r = await uploadAuthorizedImages(db, ids, user.id);
    if (!r.ok) return fail(r.error);
    revalidateEcu();
    return { ok: true, data: { batchId: r.batchId, attempted: r.attempted, uploaded: r.uploaded, reused: r.reused, failed: r.failed, pendingPermission: r.pendingPermission } };
  } catch (e) {
    console.error("uploadFuelxImagesAction failed", e);
    return fail("The upload stopped. Photos stored so far are kept; run it again to continue.");
  }
}
