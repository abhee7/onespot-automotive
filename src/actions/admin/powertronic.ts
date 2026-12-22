"use server";

// Server actions for Admin → Catalogue → Race Dynamics → PowerTRONIC.
// Permissions:
// - catalogue.edit: edit records, fitment status (not "Officially verified"), ECU generation, activate/deactivate.
// - products.publish: publish/unpublish listings (publishing re-checks checkListingPublishable, which needs an approved price).
// - catalogue.approve: the Onespot price and its approval (on the listing product), MRP confirmation, "Officially verified".
// - catalogue.import: CSV import and the listing sync / PDF provenance / official matching tools. They write only when
//   called with dryRun === false; anything else is a preview.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { db } from "@/lib/db";
import { audit, reportError } from "@/lib/audit";
import { requirePermission, type AdminUser } from "@/lib/auth/guards";
import type { Permission } from "@/lib/auth/permissions";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import {
  bulkApprovePrice,
  bulkSetActive,
  bulkSetGeneration,
  bulkSetPrice,
  bulkSetPublished,
  bulkSetStatus,
  createManufacturer,
  deleteManufacturer,
  renameManufacturer,
  resolveBulkTarget,
  saveFitment,
  saveGeneration,
  setListingApproval,
  setListingPrice,
  setListingPublished,
  type AutoUnpublished,
  type BulkResult,
} from "@/services/admin/powertronic";
import { importFitmentCsv, type ImportReport } from "@/services/admin/powertronic-import";
import {
  applyPowertronicMatching,
  applyPowertronicPdfProvenance,
  syncPowertronicListings,
  type ListingSyncReport,
  type MatchingReport,
  type PdfProvenanceReport,
} from "@/services/admin/powertronic-listings";
import {
  bulkActiveSchema,
  bulkApproveSchema,
  bulkGenerationSchema,
  bulkPriceSchema,
  bulkPublishSchema,
  bulkStatusSchema,
  csvImportSchema,
  fitmentSchema,
  generationSchema,
  listingApprovalSchema,
  listingPriceSchema,
  listingPublishSchema,
  manufacturerSchema,
  type BulkActiveInput,
  type BulkApproveInput,
  type BulkGenerationInput,
  type BulkPriceInput,
  type BulkPublishInput,
  type BulkStatusInput,
  type BulkTarget,
  type FitmentInput,
  type GenerationInput,
  type ListingApprovalInput,
  type ListingPriceInput,
  type ListingPublishInput,
} from "@/validations/powertronic";
import { isForeignKeyError, limited, problemMessage, unconfirmed } from "./checks";
import { fail, invalidId, validId, zodFail, type AdminResult } from "./result";

/** Storefront PowerTRONIC pages, listing product pages, Shop by Bike and the admin screens that show fitment data. */
function revalidateFitments(id?: string) {
  revalidatePath(POWERTRONIC.pagePath);
  revalidatePath(POWERTRONIC.listPath);
  revalidatePath("/shop-by-bike", "layout");
  revalidatePath("/products", "layout");
  revalidatePath("/brands", "layout");
  revalidatePath("/admin/powertronic", "layout");
  revalidatePath("/admin/products", "layout");
  revalidatePath("/admin");
  if (id) revalidatePath(`/admin/powertronic/${id}`);
}

const record = (user: AdminUser, action: string, entityId: string | null, summary: string, data?: Record<string, unknown>) =>
  audit({ action, actor: user, entity: "PerformanceFitment", entityId, summary: `PowerTRONIC: ${summary}`, data });

export type SaveFitmentData = { id: string; changes: number; autoUnpublished: AutoUnpublished[] };

export async function saveFitmentAction(id: string | null, input: FitmentInput): Promise<AdminResult<SaveFitmentData> & { duplicateId?: string }> {
  const user = await requirePermission("catalogue.edit");
  if (id !== null && !validId(id)) return invalidId();
  const parsed = fitmentSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await saveFitment(db, id, parsed.data, user);
    if (!r.ok) return { ...fail(r.error, r.fieldErrors), duplicateId: r.duplicateId };
    if (r.changes > 0) {
      await record(user, id ? "POWERTRONIC_UPDATE" : "POWERTRONIC_CREATE", r.id, id ? "record edited" : "record added", { changes: r.changes, status: parsed.data.status });
      revalidateFitments(r.id);
    }
    return { ok: true, data: { id: r.id, changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    await reportError("saveFitmentAction", e);
    return fail("Could not save the record. Nothing was changed.");
  }
}

// ─────────────────────────────── Single record: generation and listing

export type SimpleData = { changes: number; autoUnpublished: AutoUnpublished[] };

export async function saveGenerationAction(id: string, input: GenerationInput): Promise<AdminResult<SimpleData>> {
  const user = await requirePermission("catalogue.edit");
  if (!validId(id)) return invalidId();
  const parsed = generationSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await saveGeneration(db, id, parsed.data, user);
    if (!r.ok) return fail(r.error);
    if (r.changes > 0) {
      await record(user, "POWERTRONIC_GENERATION", id, `ECU generation set to ${parsed.data.generationStatus}`);
      revalidateFitments(id);
    }
    return { ok: true, data: { changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    await reportError("saveGenerationAction", e);
    return fail("Could not save the ECU generation. Nothing was changed.");
  }
}

export async function setListingPriceAction(id: string, input: ListingPriceInput): Promise<AdminResult<SimpleData>> {
  const user = await requirePermission("catalogue.approve");
  if (!validId(id)) return invalidId();
  const parsed = listingPriceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setListingPrice(db, id, parsed.data, user);
    if (!r.ok) return fail(r.error);
    if (r.changes > 0) {
      await record(user, "PRICE_CHANGE", id, "listing price changed", { priceTo: parsed.data.price, approved: parsed.data.approve });
      revalidateFitments(id);
    }
    return { ok: true, data: { changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    await reportError("setListingPriceAction", e);
    return fail("Could not save the Onespot price. Nothing was changed.");
  }
}

export async function setListingApprovalAction(id: string, input: ListingApprovalInput): Promise<AdminResult<SimpleData>> {
  const user = await requirePermission("catalogue.approve");
  if (!validId(id)) return invalidId();
  const parsed = listingApprovalSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setListingApproval(db, id, parsed.data, user);
    if (!r.ok) return fail(r.error);
    if (r.changes > 0) {
      await record(user, "PRICE_APPROVAL", id, `listing price ${parsed.data.approved ? "approved" : "unapproved"}`);
      revalidateFitments(id);
    }
    return { ok: true, data: { changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    await reportError("setListingApprovalAction", e);
    return fail("Could not change the price approval. Nothing was changed.");
  }
}

export async function setListingPublishedAction(id: string, input: ListingPublishInput): Promise<AdminResult<{ changed: boolean }> & { reasons?: string[] }> {
  const user = await requirePermission("products.publish");
  if (!validId(id)) return invalidId();
  const parsed = listingPublishSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setListingPublished(db, id, parsed.data, user);
    if (!r.ok) return { ...fail(r.error), reasons: r.reasons };
    if (r.changed) {
      await record(user, parsed.data.publish ? "PRODUCT_PUBLISH" : "PRODUCT_UNPUBLISH", id, `listing ${parsed.data.publish ? "published" : "unpublished"}`);
      revalidateFitments(id);
    }
    return { ok: true, data: { changed: r.changed } };
  } catch (e) {
    await reportError("setListingPublishedAction", e);
    return fail("Could not change the listing status. Nothing was changed.");
  }
}

// ─────────────────────────────── Bulk

async function bulk<T extends BulkTarget>(
  permission: Permission,
  schema: z.ZodType<T>,
  input: unknown,
  fn: (ids: string[], data: T, user: AdminUser) => Promise<BulkResult>,
  o: { action: string; confirm?: (d: T) => boolean },
): Promise<AdminResult<BulkResult>> {
  const user = await requirePermission(permission);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (o.confirm?.(parsed.data)) {
    const confirm = await unconfirmed();
    if (confirm) return confirm;
  }
  const busy = await limited(user, "bulk");
  if (busy) return busy;
  try {
    const target = await resolveBulkTarget(db, parsed.data);
    if (!target.ok) return fail(target.error);
    const data = await fn(target.ids, parsed.data, user);
    await audit({ action: o.action, actor: user, summary: `PowerTRONIC bulk change: ${data.updated} updated, ${data.skipped.length} skipped`, data: { records: target.ids.length, updated: data.updated } });
    if (data.updated > 0 || data.autoUnpublished.length > 0) revalidateFitments();
    return { ok: true, data };
  } catch (e) {
    await reportError(`PowerTRONIC ${o.action}`, e);
    return fail("The bulk update failed and was rolled back. No records were changed.");
  }
}

export async function bulkStatusAction(input: BulkStatusInput) {
  return bulk("catalogue.edit", bulkStatusSchema, input, (ids, d, u) => bulkSetStatus(db, ids, d, u), { action: "POWERTRONIC_BULK_STATUS" });
}

export async function bulkGenerationAction(input: BulkGenerationInput) {
  return bulk("catalogue.edit", bulkGenerationSchema, input, (ids, d, u) => bulkSetGeneration(db, ids, d, u), { action: "POWERTRONIC_BULK_GENERATION" });
}

export async function bulkPriceAction(input: BulkPriceInput) {
  return bulk("catalogue.approve", bulkPriceSchema, input, (ids, d, u) => bulkSetPrice(db, ids, d, u), { action: "PRICE_BULK", confirm: () => true });
}

export async function bulkApproveAction(input: BulkApproveInput) {
  return bulk("catalogue.approve", bulkApproveSchema, input, (ids, d, u) => bulkApprovePrice(db, ids, d, u), { action: "PRICE_APPROVE_BULK", confirm: () => true });
}

export async function bulkActiveAction(input: BulkActiveInput) {
  return bulk("catalogue.edit", bulkActiveSchema, input, (ids, d, u) => bulkSetActive(db, ids, d, u), { action: "POWERTRONIC_BULK_ACTIVE" });
}

export async function bulkPublishAction(input: BulkPublishInput) {
  return bulk("products.publish", bulkPublishSchema, input, (ids, d, u) => bulkSetPublished(db, ids, d, u), { action: "PRODUCT_PUBLISH_BULK", confirm: (d) => d.publish });
}

// ─────────────────────────────── Manufacturers

export async function createManufacturerAction(name: string): Promise<AdminResult<{ id: string; name: string }>> {
  const user = await requirePermission("taxonomy.edit");
  const parsed = manufacturerSchema.safeParse({ name });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await createManufacturer(db, parsed.data.name);
    if (!r.ok) return fail(r.error, { name: [r.error] });
    await audit({ action: "MOTORCYCLE_BRAND_CREATE", actor: user, entity: "MotorcycleBrand", entityId: r.id, summary: `Manufacturer ${r.name} added` });
    revalidatePath("/admin/powertronic", "layout");
    revalidatePath("/admin/motorcycles");
    return { ok: true, data: { id: r.id, name: r.name } };
  } catch (e) {
    await reportError("createManufacturerAction", e);
    return fail("Could not create the manufacturer.");
  }
}

export async function renameManufacturerAction(id: string, name: string): Promise<AdminResult<{ id: string; name: string }>> {
  const user = await requirePermission("taxonomy.edit");
  if (!validId(id)) return invalidId();
  const parsed = manufacturerSchema.safeParse({ name });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await renameManufacturer(db, id, parsed.data.name);
    if (!r.ok) return fail(r.error, { name: [r.error] });
    await audit({ action: "MOTORCYCLE_BRAND_UPDATE", actor: user, entity: "MotorcycleBrand", entityId: id, summary: `Manufacturer renamed to ${r.name}` });
    revalidateFitments();
    revalidatePath("/admin/motorcycles");
    return { ok: true, data: { id: r.id, name: r.name } };
  } catch (e) {
    await reportError("renameManufacturerAction", e);
    return fail("Could not rename the manufacturer.");
  }
}

export async function deleteManufacturerAction(id: string): Promise<AdminResult> {
  const user = await requirePermission("products.delete");
  if (!validId(id)) return invalidId();
  try {
    const r = await deleteManufacturer(db, id);
    if (!r.ok) return fail(r.error);
    await audit({ action: "MOTORCYCLE_BRAND_DELETE", actor: user, severity: "WARNING", entity: "MotorcycleBrand", entityId: id, summary: "Manufacturer deleted" });
    revalidatePath("/admin/powertronic", "layout");
    revalidatePath("/admin/motorcycles");
    return { ok: true };
  } catch (e) {
    if (isForeignKeyError(e)) return fail("Records still use this manufacturer, so it cannot be deleted.");
    await reportError("deleteManufacturerAction", e);
    return fail("Could not delete the manufacturer.");
  }
}

// ─────────────────────────────── Listing tools (catalogue.import; each supports a dry-run preview)

const PDF_PRODUCTS_FILE = "data/powertronic-2026-products.json";
const MATCHING_FILE = "data/powertronic-2026-matching.json";

async function readDataJson(rel: string): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const text = await readFile(path.join(process.cwd(), "data", path.basename(rel)), "utf8");
    return { ok: true, data: JSON.parse(text.replace(/^\uFEFF/, "")) };
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === "ENOENT") return { ok: false, error: `${rel} was not found. Generate it first (see scripts/powertronic).` };
    return { ok: false, error: `${rel} could not be read. ${await reportError("readDataJson", e)}` };
  }
}

/** Only an explicit `false` writes; a missing or odd value is a preview. A real run is limited and needs a fresh confirmation. */
async function writeGate(user: AdminUser, dryRun: unknown) {
  if (dryRun !== false) return null;
  return (await unconfirmed()) ?? (await limited(user, "import"));
}

/** Creates / refreshes one DRAFT listing product per fitment. Never changes price, approval or status. */
export async function syncListingsAction(dryRun: boolean): Promise<AdminResult<ListingSyncReport>> {
  const user = await requirePermission("catalogue.import");
  const gate = await writeGate(user, dryRun);
  if (gate) return gate;
  try {
    const data = await syncPowertronicListings(db, { dryRun: dryRun !== false, userId: user.id });
    if (!data.dryRun) {
      await audit({ action: "POWERTRONIC_LISTING_SYNC", actor: user, summary: "PowerTRONIC listings synced" });
      revalidateFitments();
    }
    return { ok: true, data };
  } catch (e) {
    return fail(`Listing sync failed: ${await problemMessage("syncListingsAction", e)}`);
  }
}

/** Applies data/powertronic-2026-products.json (PDF file / page / printed text). */
export async function applyPdfProvenanceAction(dryRun: boolean): Promise<AdminResult<PdfProvenanceReport & { file: string }>> {
  const user = await requirePermission("catalogue.import");
  const gate = await writeGate(user, dryRun);
  if (gate) return gate;
  const file = await readDataJson(PDF_PRODUCTS_FILE);
  if (!file.ok) return fail(file.error);
  try {
    const data = await applyPowertronicPdfProvenance(db, file.data, { dryRun: dryRun !== false, userId: user.id });
    if (!data.dryRun) {
      await audit({ action: "POWERTRONIC_PDF_PROVENANCE", actor: user, summary: "PDF provenance applied" });
      revalidateFitments();
    }
    return { ok: true, data: { ...data, file: PDF_PRODUCTS_FILE } };
  } catch (e) {
    return fail(`PDF provenance failed: ${await problemMessage("applyPdfProvenanceAction", e)}`);
  }
}

/** Applies data/powertronic-2026-matching.json (generation, official URL, MRP check, image match). */
export async function applyMatchingAction(dryRun: boolean): Promise<AdminResult<MatchingReport & { file: string }>> {
  const user = await requirePermission("catalogue.import");
  const gate = await writeGate(user, dryRun);
  if (gate) return gate;
  const file = await readDataJson(MATCHING_FILE);
  if (!file.ok) return fail(file.error);
  try {
    const data = await applyPowertronicMatching(db, file.data, { dryRun: dryRun !== false, userId: user.id });
    if (!data.dryRun) {
      await audit({ action: "POWERTRONIC_MATCHING", actor: user, summary: "Official matching applied" });
      revalidateFitments();
    }
    return { ok: true, data: { ...data, file: MATCHING_FILE } };
  } catch (e) {
    return fail(`Official matching failed: ${await problemMessage("applyMatchingAction", e)}`);
  }
}

// ─────────────────────────────── CSV import

/**
 * A CSV can carry Onespot prices and price approval, so it needs catalogue.import (approvers only).
 * Only `dryRun === false` writes; otherwise every line is validated and reported without writing anything.
 * `overwriteNewer` also imports rows whose record changed after the file was exported; without it those rows are refused.
 */
export async function importCsvAction(csv: string, dryRun = true, overwriteNewer = false): Promise<AdminResult<ImportReport>> {
  const user = await requirePermission("catalogue.import");
  const parsed = csvImportSchema.safeParse({ csv, overwriteNewer });
  if (!parsed.success) return zodFail(parsed.error);
  const gate = await writeGate(user, dryRun);
  if (gate) return gate;
  try {
    const data = await importFitmentCsv(db, parsed.data.csv, user.id, { dryRun: dryRun !== false, overwriteNewer: parsed.data.overwriteNewer });
    if (!data.dryRun) {
      await audit({
        action: "POWERTRONIC_CSV_IMPORT",
        actor: user,
        summary: `CSV import: ${data.created} created, ${data.updated} updated, ${data.failed.length} failed`,
        data: { total: data.total, created: data.created, updated: data.updated, unchanged: data.unchanged, failed: data.failed.length },
      });
      revalidateFitments();
    }
    return { ok: true, data };
  } catch (e) {
    return fail(`Import failed: ${await problemMessage("importCsvAction", e)}`);
  }
}
