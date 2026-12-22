"use server";

// Server actions for Admin → PowerTRONIC → Images (official Race Dynamics product images).
// Permission, upload and revoke need catalogue.approve, delete media.delete and the manifest import catalogue.import:
// they decide what may become public. Alt text, image type and order are presentation fields (catalogue.edit).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, reportError } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import {
  deletePowertronicImageRecord,
  importPowertronicImageManifest,
  setPowertronicImagePermission,
  updatePowertronicImageMeta,
  uploadAuthorizedPowertronicImages,
} from "@/services/admin/powertronic-images";
import { ptImageMetaSchema, ptImagePermissionSchema, type PtImageMetaInput } from "@/validations/powertronic-images";
import { limited, problemMessage, unconfirmed } from "./checks";
import { fail, invalidId, validId, zodFail, type AdminResult } from "./result";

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

const IMAGE = "ProductImage";

// ─────────────────────────────── Permission

/**
 * AUTHORIZED requires an evidence note (≥ 10 chars: who granted it, how and when);
 * AWAITING_PERMISSION revokes (the note is an optional reason; the service records a default when blank).
 */
export async function setImagePermissionAction(imageId: string, permission: "AUTHORIZED" | "AWAITING_PERMISSION", note: string): Promise<AdminResult> {
  const user = await requirePermission("catalogue.approve");
  if (!validId(imageId)) return invalidId();
  const parsed = ptImagePermissionSchema.safeParse({ permission, note: typeof note === "string" ? note : "" });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await setPowertronicImagePermission(db, imageId, parsed.data, user.id);
    if (!r.ok) return fail(r.error);
    await audit({ action: "IMAGE_PERMISSION", actor: user, severity: "WARNING", entity: IMAGE, entityId: imageId, summary: `PowerTRONIC photo set to ${parsed.data.permission}` });
    revalidateImages();
    return { ok: true };
  } catch (e) {
    await reportError("setImagePermissionAction", e);
    return fail("Could not update the image permission. Nothing was changed.");
  }
}

// ─────────────────────────────── Upload

const uploadSchema = z.union([z.literal("all"), z.array(z.string().trim().min(1).max(64)).min(1).max(200)]);

/** Uploads AUTHORIZED images to Cloudinary (one, several, or "all"). */
export async function uploadImagesAction(imageIds: string[] | "all"): Promise<AdminResult<UploadImagesData>> {
  const user = await requirePermission("catalogue.approve");
  const parsed = uploadSchema.safeParse(imageIds);
  if (!parsed.success) return fail("Choose at least one authorised image to upload.");
  const busy = await limited(user, "bulk");
  if (busy) return busy;
  try {
    const r = await uploadAuthorizedPowertronicImages(db, parsed.data, user.id);
    if (!r.ok) return fail(r.error);
    const { ok: _ok, ...data } = r;
    void _ok;
    await audit({ action: "CATALOGUE_IMAGES", actor: user, summary: "PowerTRONIC photos uploaded", data: { requested: parsed.data === "all" ? "all" : parsed.data.length } });
    revalidateImages();
    return { ok: true, data };
  } catch (e) {
    return fail(`The upload failed. ${await problemMessage("uploadImagesAction", e)}`);
  }
}

// ─────────────────────────────── Metadata

/** Alt text, position and image type only. */
export async function updateImageMetaAction(imageId: string, input: PtImageMetaInput): Promise<AdminResult> {
  const user = await requirePermission("catalogue.edit");
  if (!validId(imageId)) return invalidId();
  const parsed = ptImageMetaSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await updatePowertronicImageMeta(db, imageId, parsed.data, user.id);
    if (!r.ok) return fail(r.error);
    await audit({ action: "IMAGE_UPDATE", actor: user, entity: IMAGE, entityId: imageId, summary: "PowerTRONIC photo details edited", data: { fields: Object.keys(parsed.data) } });
    revalidateImages();
    return { ok: true };
  } catch (e) {
    await reportError("updateImageMetaAction", e);
    return fail("Could not save the image details. Nothing was changed.");
  }
}

// ─────────────────────────────── Delete

/** The service refuses UPLOADED rows. */
export async function deleteImageAction(imageId: string): Promise<AdminResult> {
  const user = await requirePermission("media.delete");
  if (!validId(imageId)) return invalidId();
  try {
    const r = await deletePowertronicImageRecord(db, imageId, user.id);
    if (!r.ok) return fail(r.error);
    await audit({ action: "IMAGE_DELETE", actor: user, severity: "WARNING", entity: IMAGE, entityId: imageId, summary: "PowerTRONIC photo record deleted" });
    revalidateImages();
    return { ok: true };
  } catch (e) {
    await reportError("deleteImageAction", e);
    return fail("Could not delete the image record.");
  }
}

// ─────────────────────────────── Manifest import

/**
 * Reads `data/powertronic-images.json` from the project root on the server (never from the browser).
 * Call with dryRun=true first to show what would change, then dryRun=false to write.
 */
export async function importManifestAction(dryRun: boolean): Promise<AdminResult<ManifestImportData>> {
  const user = await requirePermission("catalogue.import");
  const isDry = dryRun !== false;
  if (!isDry) {
    const gate = (await unconfirmed()) ?? (await limited(user, "import"));
    if (gate) return gate;
  }
  let manifest: unknown;
  try {
    const text = await readFile(MANIFEST_FILE, "utf8");
    manifest = JSON.parse(text.replace(/^﻿/, ""));
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === "ENOENT") {
      return fail(`No manifest found. Add ${MANIFEST_DISPLAY} to the project folder on the server, then try again.`);
    }
    if (e instanceof SyntaxError) return fail(`${MANIFEST_DISPLAY} is not valid JSON: ${e.message}`);
    return fail(`Could not read ${MANIFEST_DISPLAY}. ${await reportError("importManifestAction", e)}`);
  }
  try {
    const r = await importPowertronicImageManifest(db, manifest, { userId: user.id, dryRun: isDry });
    if (!r.ok) return fail(r.error);
    const { ok: _ok, ...rest } = r;
    void _ok;
    if (!isDry) {
      await audit({ action: "IMAGE_MANIFEST_IMPORT", actor: user, summary: "PowerTRONIC image manifest imported" });
      revalidateImages();
    }
    return { ok: true, data: { ...rest, dryRun: isDry } };
  } catch (e) {
    return fail(`${isDry ? "The manifest check failed." : "The import failed."} ${await problemMessage("importManifestAction", e)}`);
  }
}
