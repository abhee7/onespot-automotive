"use server";

// Server actions for Admin → PowerTRONIC → Images (official Race Dynamics product images).
// Permission, upload, revoke, delete and manifest import are ADMIN only: they decide what may become public.
// Alt text, image type and order are presentation fields; like other non-price PowerTRONIC fields
// (see powertronic.ts) ADMIN + STAFF may edit them.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import {
  deletePowertronicImageRecord,
  importPowertronicImageManifest,
  setPowertronicImagePermission,
  updatePowertronicImageMeta,
  uploadAuthorizedPowertronicImages,
} from "@/services/admin/powertronic-images";
import { ptImageMetaSchema, ptImagePermissionSchema, type PtImageMetaInput } from "@/validations/powertronic-images";
import { fail, invalidId, validId, zodFail, type AdminResult } from "./result";

const EDITORS = ["ADMIN", "STAFF"] as const;
const ADMIN_ONLY = ["ADMIN"] as const;

const MANIFEST_FILE = path.join(process.cwd(), "data", "powertronic-images.json");
const MANIFEST_DISPLAY = "data/powertronic-images.json";

type ImportOk = Extract<Awaited<ReturnType<typeof importPowertronicImageManifest>>, { ok: true }>;
type UploadOk = Extract<Awaited<ReturnType<typeof uploadAuthorizedPowertronicImages>>, { ok: true }>;
export type ManifestImportData = Omit<ImportOk, "ok"> & { dryRun: boolean };
export type UploadImagesData = Omit<UploadOk, "ok">;

/** The images admin page, the storefront PowerTRONIC page and the product pages that can show these images. */
function revalidateImages() {
  revalidatePath("/admin/powertronic/images");
  revalidatePath(POWERTRONIC.pagePath);
  revalidatePath(`/products/${POWERTRONIC.productSlug}`);
  for (const a of POWERTRONIC.accessories) revalidatePath(`/products/${a.slug}`);
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? `${fallback} ${e.message}` : fallback;
}

// ─────────────────────────────── Permission

/**
 * ADMIN only. AUTHORIZED requires an evidence note (≥ 10 chars: who granted it, how and when);
 * AWAITING_PERMISSION revokes (the note is an optional reason; the service records a default when blank).
 */
export async function setImagePermissionAction(imageId: string, permission: "AUTHORIZED" | "AWAITING_PERMISSION", note: string): Promise<AdminResult> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(imageId)) return invalidId();
  const parsed = ptImagePermissionSchema.safeParse({ permission, note: typeof note === "string" ? note : "" });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setPowertronicImagePermission(db, imageId, parsed.data, user.id);
    if (!r.ok) return fail(r.error);
    revalidateImages();
    return { ok: true };
  } catch (e) {
    console.error("setImagePermissionAction failed", e);
    return fail("Could not update the image permission. Nothing was changed.");
  }
}

// ─────────────────────────────── Upload

const uploadSchema = z.union([z.literal("all"), z.array(z.string().trim().min(1).max(64)).min(1).max(200)]);

/** ADMIN only. Uploads AUTHORIZED images to Cloudinary (one, several, or "all"). */
export async function uploadImagesAction(imageIds: string[] | "all"): Promise<AdminResult<UploadImagesData>> {
  const user = await requireRole([...ADMIN_ONLY]);
  const parsed = uploadSchema.safeParse(imageIds);
  if (!parsed.success) return fail("Choose at least one authorised image to upload.");
  try {
    const r = await uploadAuthorizedPowertronicImages(db, parsed.data, user.id);
    if (!r.ok) return fail(r.error);
    const { ok: _ok, ...data } = r;
    void _ok;
    revalidateImages();
    return { ok: true, data };
  } catch (e) {
    console.error("uploadImagesAction failed", e);
    return fail(errorMessage(e, "The upload failed."));
  }
}

// ─────────────────────────────── Metadata

/** ADMIN + STAFF: alt text, position and image type only. */
export async function updateImageMetaAction(imageId: string, input: PtImageMetaInput): Promise<AdminResult> {
  const user = await requireRole([...EDITORS]);
  if (!validId(imageId)) return invalidId();
  const parsed = ptImageMetaSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await updatePowertronicImageMeta(db, imageId, parsed.data, user.id);
    if (!r.ok) return fail(r.error);
    revalidateImages();
    return { ok: true };
  } catch (e) {
    console.error("updateImageMetaAction failed", e);
    return fail("Could not save the image details. Nothing was changed.");
  }
}

// ─────────────────────────────── Delete

/** ADMIN only. The service refuses UPLOADED rows. */
export async function deleteImageAction(imageId: string): Promise<AdminResult> {
  const user = await requireRole([...ADMIN_ONLY]);
  if (!validId(imageId)) return invalidId();
  try {
    const r = await deletePowertronicImageRecord(db, imageId, user.id);
    if (!r.ok) return fail(r.error);
    revalidateImages();
    return { ok: true };
  } catch (e) {
    console.error("deleteImageAction failed", e);
    return fail("Could not delete the image record.");
  }
}

// ─────────────────────────────── Manifest import

/**
 * ADMIN only. Reads `data/powertronic-images.json` from the project root on the server (never from the browser).
 * Call with dryRun=true first to show what would change, then dryRun=false to write.
 */
export async function importManifestAction(dryRun: boolean): Promise<AdminResult<ManifestImportData>> {
  const user = await requireRole([...ADMIN_ONLY]);
  let manifest: unknown;
  try {
    const text = await readFile(MANIFEST_FILE, "utf8");
    manifest = JSON.parse(text.replace(/^﻿/, ""));
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === "ENOENT") {
      return fail(`No manifest found. Add ${MANIFEST_DISPLAY} to the project folder on the server, then try again.`);
    }
    if (e instanceof SyntaxError) return fail(`${MANIFEST_DISPLAY} is not valid JSON: ${e.message}`);
    console.error("importManifestAction read failed", e);
    return fail(`Could not read ${MANIFEST_DISPLAY}.`);
  }
  const isDry = dryRun !== false;
  try {
    const r = await importPowertronicImageManifest(db, manifest, { userId: user.id, dryRun: isDry });
    if (!r.ok) return fail(r.error);
    const { ok: _ok, ...rest } = r;
    void _ok;
    if (!isDry) revalidateImages();
    return { ok: true, data: { ...rest, dryRun: isDry } };
  } catch (e) {
    console.error("importManifestAction failed", e);
    return fail(errorMessage(e, isDry ? "The manifest check failed." : "The import failed."));
  }
}
