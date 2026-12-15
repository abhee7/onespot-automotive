"use server";

// Server actions for Admin → Catalogue → Race Dynamics → PowerTRONIC.
// Roles:
// - ADMIN + STAFF: edit records, fitment status, ECU generation, activate/deactivate, publish/unpublish listings
//   (publishing re-checks checkListingPublishable, which needs an ADMIN-approved price).
// - ADMIN only: the Onespot price and its approval (on the listing product), MRP confirmation, CSV import and the
//   listing sync / PDF provenance / official matching tools.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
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
import { fail, invalidId, validId, zodFail, type AdminResult } from "./result";

const EDITORS = ["ADMIN", "STAFF"] as const;
const ADMIN_ONLY = ["ADMIN"] as const;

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

export type SaveFitmentData = { id: string; changes: number; autoUnpublished: AutoUnpublished[] };

export async function saveFitmentAction(id: string | null, input: FitmentInput): Promise<AdminResult<SaveFitmentData> & { duplicateId?: string }> {
  const user = await requireRole([...EDITORS]);
  if (id !== null && !validId(id)) return invalidId();
  const parsed = fitmentSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await saveFitment(db, id, parsed.data, user);
    if (!r.ok) return { ...fail(r.error, r.fieldErrors), duplicateId: r.duplicateId };
    if (r.changes > 0) revalidateFitments(r.id);
    return { ok: true, data: { id: r.id, changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    console.error("saveFitmentAction failed", e);
    return fail("Could not save the record. Nothing was changed.");
  }
}

// ─────────────────────────────── Single record: generation and listing

export type SimpleData = { changes: number; autoUnpublished: AutoUnpublished[] };

export async function saveGenerationAction(id: string, input: GenerationInput): Promise<AdminResult<SimpleData>> {
  const user = await requireRole([...EDITORS]);
  if (!validId(id)) return invalidId();
  const parsed = generationSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await saveGeneration(db, id, parsed.data, user);
    if (!r.ok) return fail(r.error);
    if (r.changes > 0) revalidateFitments(id);
    return { ok: true, data: { changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    console.error("saveGenerationAction failed", e);
    return fail("Could not save the ECU generation. Nothing was changed.");
  }
}

/** ADMIN only. */
export async function setListingPriceAction(id: string, input: ListingPriceInput): Promise<AdminResult<SimpleData>> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(id)) return invalidId();
  const parsed = listingPriceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setListingPrice(db, id, parsed.data, user);
    if (!r.ok) return fail(r.error);
    if (r.changes > 0) revalidateFitments(id);
    return { ok: true, data: { changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    console.error("setListingPriceAction failed", e);
    return fail("Could not save the Onespot price. Nothing was changed.");
  }
}

/** ADMIN only. */
export async function setListingApprovalAction(id: string, input: ListingApprovalInput): Promise<AdminResult<SimpleData>> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(id)) return invalidId();
  const parsed = listingApprovalSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setListingApproval(db, id, parsed.data, user);
    if (!r.ok) return fail(r.error);
    if (r.changes > 0) revalidateFitments(id);
    return { ok: true, data: { changes: r.changes, autoUnpublished: r.autoUnpublished } };
  } catch (e) {
    console.error("setListingApprovalAction failed", e);
    return fail("Could not change the price approval. Nothing was changed.");
  }
}

export async function setListingPublishedAction(id: string, input: ListingPublishInput): Promise<AdminResult<{ changed: boolean }> & { reasons?: string[] }> {
  const user = await requireRole([...EDITORS]);
  if (!validId(id)) return invalidId();
  const parsed = listingPublishSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setListingPublished(db, id, parsed.data, user);
    if (!r.ok) return { ...fail(r.error), reasons: r.reasons };
    if (r.changed) revalidateFitments(id);
    return { ok: true, data: { changed: r.changed } };
  } catch (e) {
    console.error("setListingPublishedAction failed", e);
    return fail("Could not change the listing status. Nothing was changed.");
  }
}

// ─────────────────────────────── Bulk

type ActionUser = Awaited<ReturnType<typeof requireRole>>;

async function bulk<T extends BulkTarget>(
  roles: readonly ("ADMIN" | "STAFF")[],
  schema: z.ZodType<T>,
  input: unknown,
  fn: (ids: string[], data: T, user: ActionUser) => Promise<BulkResult>,
): Promise<AdminResult<BulkResult>> {
  const user = await requireRole([...roles]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const target = await resolveBulkTarget(db, parsed.data);
    if (!target.ok) return fail(target.error);
    const data = await fn(target.ids, parsed.data, user);
    if (data.updated > 0 || data.autoUnpublished.length > 0) revalidateFitments();
    return { ok: true, data };
  } catch (e) {
    console.error("PowerTRONIC bulk action failed", e);
    return fail("The bulk update failed and was rolled back. No records were changed.");
  }
}

export async function bulkStatusAction(input: BulkStatusInput) {
  return bulk(EDITORS, bulkStatusSchema, input, (ids, d, u) => bulkSetStatus(db, ids, d, u));
}

export async function bulkGenerationAction(input: BulkGenerationInput) {
  return bulk(EDITORS, bulkGenerationSchema, input, (ids, d, u) => bulkSetGeneration(db, ids, d, u));
}

export async function bulkPriceAction(input: BulkPriceInput) {
  return bulk(ADMIN_ONLY, bulkPriceSchema, input, (ids, d, u) => bulkSetPrice(db, ids, d, u));
}

export async function bulkApproveAction(input: BulkApproveInput) {
  return bulk(ADMIN_ONLY, bulkApproveSchema, input, (ids, d, u) => bulkApprovePrice(db, ids, d, u));
}

export async function bulkActiveAction(input: BulkActiveInput) {
  return bulk(EDITORS, bulkActiveSchema, input, (ids, d, u) => bulkSetActive(db, ids, d, u));
}

export async function bulkPublishAction(input: BulkPublishInput) {
  return bulk(EDITORS, bulkPublishSchema, input, (ids, d, u) => bulkSetPublished(db, ids, d, u));
}

// ─────────────────────────────── Manufacturers

export async function createManufacturerAction(name: string): Promise<AdminResult<{ id: string; name: string }>> {
  await requireRole([...EDITORS]);
  const parsed = manufacturerSchema.safeParse({ name });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await createManufacturer(db, parsed.data.name);
    if (!r.ok) return fail(r.error, { name: [r.error] });
    revalidatePath("/admin/powertronic", "layout");
    revalidatePath("/admin/motorcycles");
    return { ok: true, data: { id: r.id, name: r.name } };
  } catch (e) {
    console.error("createManufacturerAction failed", e);
    return fail("Could not create the manufacturer.");
  }
}

export async function renameManufacturerAction(id: string, name: string): Promise<AdminResult<{ id: string; name: string }>> {
  await requireRole([...EDITORS]);
  if (!validId(id)) return invalidId();
  const parsed = manufacturerSchema.safeParse({ name });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await renameManufacturer(db, id, parsed.data.name);
    if (!r.ok) return fail(r.error, { name: [r.error] });
    revalidateFitments();
    revalidatePath("/admin/motorcycles");
    return { ok: true, data: { id: r.id, name: r.name } };
  } catch (e) {
    console.error("renameManufacturerAction failed", e);
    return fail("Could not rename the manufacturer.");
  }
}

export async function deleteManufacturerAction(id: string): Promise<AdminResult> {
  await requireRole([...EDITORS]);
  if (!validId(id)) return invalidId();
  try {
    const r = await deleteManufacturer(db, id);
    if (!r.ok) return fail(r.error);
    revalidatePath("/admin/powertronic", "layout");
    revalidatePath("/admin/motorcycles");
    return { ok: true };
  } catch (e) {
    console.error("deleteManufacturerAction failed", e);
    return fail("Could not delete the manufacturer.");
  }
}

// ─────────────────────────────── Listing tools (ADMIN only; each supports a dry-run preview)

const PDF_PRODUCTS_FILE = "data/powertronic-2026-products.json";
const MATCHING_FILE = "data/powertronic-2026-matching.json";

async function readDataJson(rel: string): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const text = await readFile(path.join(process.cwd(), "data", path.basename(rel)), "utf8");
    return { ok: true, data: JSON.parse(text.replace(/^﻿/, "")) };
  } catch (e) {
    const code = (e as { code?: string })?.code;
    return { ok: false, error: code === "ENOENT" ? `${rel} was not found. Generate it first (see scripts/powertronic).` : `${rel} could not be read: ${e instanceof Error ? e.message : "unknown error"}` };
  }
}

/** ADMIN only. Creates / refreshes one DRAFT listing product per fitment. Never changes price, approval or status. */
export async function syncListingsAction(dryRun: boolean): Promise<AdminResult<ListingSyncReport>> {
  const user = await requireRole([...ADMIN_ONLY]);
  try {
    const data = await syncPowertronicListings(db, { dryRun: dryRun === true, userId: user.id });
    if (!data.dryRun) revalidateFitments();
    return { ok: true, data };
  } catch (e) {
    console.error("syncListingsAction failed", e);
    return fail(`Listing sync failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
}

/** ADMIN only. Applies data/powertronic-2026-products.json (PDF file / page / printed text). */
export async function applyPdfProvenanceAction(dryRun: boolean): Promise<AdminResult<PdfProvenanceReport & { file: string }>> {
  const user = await requireRole([...ADMIN_ONLY]);
  const file = await readDataJson(PDF_PRODUCTS_FILE);
  if (!file.ok) return fail(file.error);
  try {
    const data = await applyPowertronicPdfProvenance(db, file.data, { dryRun: dryRun === true, userId: user.id });
    if (!data.dryRun) revalidateFitments();
    return { ok: true, data: { ...data, file: PDF_PRODUCTS_FILE } };
  } catch (e) {
    console.error("applyPdfProvenanceAction failed", e);
    return fail(`PDF provenance failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
}

/** ADMIN only. Applies data/powertronic-2026-matching.json (generation, official URL, MRP check, image match). */
export async function applyMatchingAction(dryRun: boolean): Promise<AdminResult<MatchingReport & { file: string }>> {
  const user = await requireRole([...ADMIN_ONLY]);
  const file = await readDataJson(MATCHING_FILE);
  if (!file.ok) return fail(file.error);
  try {
    const data = await applyPowertronicMatching(db, file.data, { dryRun: dryRun === true, userId: user.id });
    if (!data.dryRun) revalidateFitments();
    return { ok: true, data: { ...data, file: MATCHING_FILE } };
  } catch (e) {
    console.error("applyMatchingAction failed", e);
    return fail(`Official matching failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
}

// ─────────────────────────────── CSV import

/**
 * ADMIN only: a CSV can carry Onespot prices and price approval, which only an admin may change.
 * `dryRun` validates every line and reports what would happen without writing anything. `overwriteNewer` also imports
 * rows whose record changed after the file was exported; without it those rows are refused.
 */
export async function importCsvAction(csv: string, dryRun = false, overwriteNewer = false): Promise<AdminResult<ImportReport>> {
  const user = await requireRole([...ADMIN_ONLY]);
  const parsed = csvImportSchema.safeParse({ csv, overwriteNewer });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const data = await importFitmentCsv(db, parsed.data.csv, user.id, { dryRun: dryRun === true, overwriteNewer: parsed.data.overwriteNewer });
    if (!data.dryRun) revalidateFitments();
    return { ok: true, data };
  } catch (e) {
    console.error("importCsvAction failed", e);
    return fail(`Import failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
}
