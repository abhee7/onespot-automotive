"use server";

// Server actions for Admin → Catalogue → Race Dynamics → PowerTRONIC compatibility.
// ADMIN + STAFF may edit records and statuses; only ADMIN may change Onespot price, price approval or MRP confirmation.
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import {
  bulkApprovePrice,
  bulkSetActive,
  bulkSetPrice,
  bulkSetStatus,
  createManufacturer,
  deleteManufacturer,
  renameManufacturer,
  saveFitment,
  type BulkResult,
} from "@/services/admin/powertronic";
import { importFitmentCsv, type ImportReport } from "@/services/admin/powertronic-import";
import {
  bulkActiveSchema,
  bulkApproveSchema,
  bulkPriceSchema,
  bulkStatusSchema,
  csvImportSchema,
  fitmentSchema,
  manufacturerSchema,
  type BulkActiveInput,
  type BulkApproveInput,
  type BulkPriceInput,
  type BulkStatusInput,
  type FitmentInput,
} from "@/validations/powertronic";
import { fail, invalidId, validId, zodFail, type AdminResult } from "./result";

const EDITORS = ["ADMIN", "STAFF"] as const;
const ADMIN_ONLY = ["ADMIN"] as const;

/** Storefront PowerTRONIC pages, Shop by Bike and the admin screens that show fitment data. */
function revalidateFitments(id?: string) {
  revalidatePath(POWERTRONIC.pagePath);
  revalidatePath(POWERTRONIC.listPath);
  revalidatePath("/shop-by-bike", "layout");
  revalidatePath(`/products/${POWERTRONIC.productSlug}`);
  revalidatePath("/admin/powertronic", "layout");
  revalidatePath("/admin");
  if (id) revalidatePath(`/admin/powertronic/${id}`);
}

export type SaveFitmentData = { id: string; changes: number };

export async function saveFitmentAction(id: string | null, input: FitmentInput): Promise<AdminResult<SaveFitmentData> & { duplicateId?: string }> {
  const user = await requireRole([...EDITORS]);
  if (id !== null && !validId(id)) return invalidId();
  const parsed = fitmentSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await saveFitment(db, id, parsed.data, user);
    if (!r.ok) return { ...fail(r.error, r.fieldErrors), duplicateId: r.duplicateId };
    if (r.changes > 0) revalidateFitments(r.id);
    return { ok: true, data: { id: r.id, changes: r.changes } };
  } catch (e) {
    console.error("saveFitmentAction failed", e);
    return fail("Could not save the record. Nothing was changed.");
  }
}

async function bulk<T>(
  roles: readonly ("ADMIN" | "STAFF")[],
  schema: z.ZodType<T>,
  input: unknown,
  fn: (data: T, user: Awaited<ReturnType<typeof requireRole>>) => Promise<BulkResult>,
): Promise<AdminResult<BulkResult>> {
  const user = await requireRole([...roles]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const data = await fn(parsed.data, user);
    if (data.updated > 0) revalidateFitments();
    return { ok: true, data };
  } catch (e) {
    console.error("PowerTRONIC bulk action failed", e);
    return fail("The bulk update failed and was rolled back. No records were changed.");
  }
}

export async function bulkStatusAction(input: BulkStatusInput) {
  return bulk(EDITORS, bulkStatusSchema, input, (d, u) => bulkSetStatus(db, d, u));
}

export async function bulkPriceAction(input: BulkPriceInput) {
  return bulk(ADMIN_ONLY, bulkPriceSchema, input, (d, u) => bulkSetPrice(db, d, u));
}

export async function bulkApproveAction(input: BulkApproveInput) {
  return bulk(ADMIN_ONLY, bulkApproveSchema, input, (d, u) => bulkApprovePrice(db, d, u));
}

export async function bulkActiveAction(input: BulkActiveInput) {
  return bulk(EDITORS, bulkActiveSchema, input, (d, u) => bulkSetActive(db, d, u));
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

// ─────────────────────────────── CSV import

/**
 * ADMIN only: a CSV can carry Onespot prices and price approval, which only an admin may change.
 * `dryRun` validates every line and reports what would happen without writing anything.
 */
export async function importCsvAction(csv: string, dryRun = false): Promise<AdminResult<ImportReport>> {
  const user = await requireRole([...ADMIN_ONLY]);
  const parsed = csvImportSchema.safeParse({ csv });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const data = await importFitmentCsv(db, parsed.data.csv, user.id, { dryRun: dryRun === true });
    if (!data.dryRun) revalidateFitments();
    return { ok: true, data };
  } catch (e) {
    console.error("importCsvAction failed", e);
    return fail(`Import failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
}
