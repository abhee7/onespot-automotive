import "server-only";
// Official Race Dynamics PowerTRONIC product images for the three RD products (ECU, Map Switch, Quickshifter).
//
// Life cycle: manifest import → AWAITING_PERMISSION (source reference only, never public)
//   → AUTHORIZED (admin records the permission evidence) → UPLOADED (copied unmodified to Cloudinary; public).
// Revoking returns a row to AWAITING_PERMISSION, which hides it from the storefront at once
// (publicImageWhere = UPLOADED only).
//
// Rules:
// - Only images of the three RD products are ever read or written here.
// - The import never touches AUTHORIZED / UPLOADED rows, images that are not in the manifest, or alt / sortOrder
//   once a row exists (a differing value is treated as an admin edit and kept).
// - Uploads send the ORIGINAL file; thumbnails and responsive sizes are produced at delivery time.
//
// The CLI (scripts/powertronic/import-images.ts) runs this module with the "react-server" condition so the
// "server-only" marker resolves to its empty build.
import type { PrismaClient, ProductImageType } from "../../generated/prisma/client";
import { POWERTRONIC } from "../../lib/powertronic/constants";
import {
  POWERTRONIC_IMAGE_SKUS,
  isOfficialPowertronicHost,
  normaliseImageUrl,
  parsePowertronicImageManifest,
  ptImageMetaSchema,
  ptImagePermissionSchema,
  formatManifestIssues,
} from "../../validations/powertronic-images";
import { finishBatch, startBatch, writeLog, writeLogs, type LogInput } from "./catalogue/logs";
import { cloudinaryConfigured, uploadFromUrl } from "./storage";

export type PtImageRow = {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  url: string;
  sourceUrl: string | null;
  sourcePageUrl: string | null;
  alt: string;
  sortOrder: number;
  imageType: string | null;
  permission: string;
  permissionNote: string | null;
  permissionUpdatedAt: Date | null;
  publicId: string | null;
  width: number | null;
  height: number | null;
  createdAt: Date;
};

type Fail = { ok: false; error: string };

const PT_SKUS: readonly string[] = POWERTRONIC_IMAGE_SKUS;
// keep the validation list and the catalogue constants in step
const CATALOGUE_SKUS = [POWERTRONIC.productSku, ...POWERTRONIC.accessories.map((a) => a.sku)];
if (CATALOGUE_SKUS.length !== PT_SKUS.length || CATALOGUE_SKUS.some((s) => !PT_SKUS.includes(s))) {
  throw new Error("POWERTRONIC_IMAGE_SKUS is out of sync with POWERTRONIC constants");
}

const UPLOAD_GAP_MS = 500;
const MAX_UPLOAD_IDS = 200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

type PtProduct = { id: string; sku: string; name: string; slug: string };

async function ptProducts(db: PrismaClient): Promise<PtProduct[]> {
  const rows = await db.product.findMany({ where: { sku: { in: [...PT_SKUS] } }, select: { id: true, sku: true, name: true, slug: true } });
  return rows.filter((r): r is PtProduct => !!r.sku).sort((a, b) => PT_SKUS.indexOf(a.sku) - PT_SKUS.indexOf(b.sku));
}

/** Loads one image only if it belongs to one of the three RD products. */
async function ptImage(db: PrismaClient, imageId: string) {
  if (!imageId || typeof imageId !== "string") return null;
  const img = await db.productImage.findUnique({ where: { id: imageId }, include: { product: { select: { id: true, sku: true, slug: true, name: true } } } });
  if (!img || !img.product.sku || !PT_SKUS.includes(img.product.sku)) return null;
  return img;
}

/** Cloudinary folder (under "onespot/") for new official photos. Photos stored earlier keep their address. */
export function powertronicFolder(sku: string | null, generation: string | null): string {
  if (sku === "RD-PT-QUICKSHIFTER") return "powertronic/quickshifter";
  if (sku === "RD-PT-MAP-SWITCH") return "powertronic/dual-map-switch";
  return generation === "V3" ? "powertronic/ecu-v3" : generation === "V4" ? "powertronic/ecu-v4" : "powertronic/ecu";
}

const NOT_PT = "Image not found, or it does not belong to a Race Dynamics PowerTRONIC product.";

// ───────────────────────────────────────────── list

/** Images of the three RD products, ordered by product (ECU, Map Switch, Quickshifter) then sortOrder. */
export async function listPowertronicImages(db: PrismaClient): Promise<PtImageRow[]> {
  const products = await ptProducts(db);
  if (!products.length) return [];
  const byId = new Map(products.map((p, i) => [p.id, { p, i }]));
  const images = await db.productImage.findMany({
    where: { productId: { in: products.map((p) => p.id) } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return images
    .map((img) => ({ img, rank: byId.get(img.productId)!.i }))
    .sort((a, b) => a.rank - b.rank) // stable: keeps the sortOrder ordering inside each product
    .map(({ img }) => {
      const p = byId.get(img.productId)!.p;
      return {
        id: img.id,
        productId: img.productId,
        productSku: p.sku,
        productName: p.name,
        url: img.url,
        sourceUrl: img.sourceUrl,
        sourcePageUrl: img.sourcePageUrl,
        alt: img.alt,
        sortOrder: img.sortOrder,
        imageType: img.imageType,
        permission: img.permission,
        permissionNote: img.permissionNote,
        permissionUpdatedAt: img.permissionUpdatedAt,
        publicId: img.publicId,
        width: img.width,
        height: img.height,
        createdAt: img.createdAt,
      };
    });
}

// ───────────────────────────────────────────── manifest import

type CreatePlan = {
  kind: "create";
  entryId: string;
  productId: string;
  sku: string;
  data: { url: string; sourceUrl: string; sourcePageUrl: string; imageType: ProductImageType; alt: string; sortOrder: number; width: number | null; height: number | null };
};
type UpdatePlan = { kind: "update"; entryId: string; productId: string; sku: string; imageId: string; data: Record<string, unknown>; fields: string[] };

/**
 * Upserts manifest images keyed by (productId, sourceUrl = manifest imageUrl). New rows are AWAITING_PERMISSION with
 * url = the source reference. Existing AWAITING_PERMISSION rows only get sourcePageUrl / imageType / width / height
 * refreshed; AUTHORIZED / UPLOADED rows and images not in the manifest are never touched. One ImportBatch
 * (POWERTRONIC_IMAGE_IMPORT) per real run; all row writes happen in one transaction.
 */
export async function importPowertronicImageManifest(
  db: PrismaClient,
  manifest: unknown,
  opts: { userId?: string | null; dryRun?: boolean } = {},
): Promise<{ ok: true; created: number; updated: number; skipped: number; batchId: string | null; warnings: string[] } | Fail> {
  const parsed = parsePowertronicImageManifest(manifest);
  if (!parsed.ok) return parsed;
  const { images: entries, generatedAt } = parsed.data;
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const warnings: string[] = [];

  const products = await ptProducts(db);
  const bySku = new Map(products.map((p) => [p.sku, p]));
  const missing = [...new Set(entries.map((e) => e.productSku))].filter((s) => !bySku.has(s));
  if (missing.length) return { ok: false, error: `Product(s) not found: ${missing.join(", ")}. Run the PowerTRONIC catalogue import first.` };

  const existing = await db.productImage.findMany({ where: { productId: { in: products.map((p) => p.id) } } });
  const key = (productId: string, url: string) => `${productId}\n${normaliseImageUrl(url)}`;
  const existingByKey = new Map<string, (typeof existing)[number]>();
  for (const img of existing) if (img.sourceUrl) existingByKey.set(key(img.productId, img.sourceUrl), img);

  const plans: (CreatePlan | UpdatePlan)[] = [];
  let unchanged = 0;
  let protectedRows = 0;
  const touched = new Set<string>();

  for (const e of entries) {
    const product = bySku.get(e.productSku)!;
    const prev = existingByKey.get(key(product.id, e.imageUrl));
    if (!e.matchesPdfReference) warnings.push(`${e.id}: does not match the PDF reference image — check it before authorising`);

    if (!prev) {
      plans.push({
        kind: "create",
        entryId: e.id,
        productId: product.id,
        sku: product.sku,
        data: {
          url: e.imageUrl,
          sourceUrl: e.imageUrl,
          sourcePageUrl: e.sourcePageUrl,
          imageType: e.imageType,
          alt: e.alt,
          sortOrder: e.galleryPosition,
          width: e.width ?? null,
          height: e.height ?? null,
        },
      });
      continue;
    }
    touched.add(prev.id);
    if (prev.permission !== "AWAITING_PERMISSION") {
      protectedRows++;
      warnings.push(`${e.id}: existing image is ${prev.permission}; left unchanged`);
      continue;
    }
    const data: Record<string, unknown> = {};
    if (prev.sourcePageUrl !== e.sourcePageUrl) data.sourcePageUrl = e.sourcePageUrl;
    if (prev.imageType !== e.imageType) data.imageType = e.imageType;
    if (e.width != null && prev.width !== e.width) data.width = e.width;
    if (e.height != null && prev.height !== e.height) data.height = e.height;
    // alt / sortOrder belong to the admin once the row exists: a differing value is treated as an edit and kept
    if (prev.alt !== e.alt) warnings.push(`${e.id}: alt text differs from the manifest; kept the current value`);
    if (prev.sortOrder !== e.galleryPosition) warnings.push(`${e.id}: position ${prev.sortOrder} differs from manifest ${e.galleryPosition}; kept the current value`);
    const fields = Object.keys(data);
    if (fields.length) plans.push({ kind: "update", entryId: e.id, productId: product.id, sku: product.sku, imageId: prev.id, data, fields });
    else unchanged++;
  }

  // images of these products that are not in this manifest are reported, never changed
  const manifestProducts = new Set(entries.map((e) => bySku.get(e.productSku)!.id));
  for (const p of products) {
    if (!manifestProducts.has(p.id)) continue;
    const others = existing.filter((img) => img.productId === p.id && !touched.has(img.id));
    if (others.length) warnings.push(`${p.sku}: ${others.length} existing image(s) are not in this manifest; left unchanged`);
  }

  const created = plans.filter((p) => p.kind === "create").length;
  const updated = plans.length - created;
  const skipped = unchanged + protectedRows;
  if (dry) return { ok: true, created, updated, skipped, batchId: null, warnings };

  const batch = await startBatch(db, "POWERTRONIC_IMAGE_IMPORT", { userId, total: entries.length, notes: `PowerTRONIC image manifest (generated ${generatedAt})` });
  const logs: LogInput[] = [];
  try {
    await db.$transaction(
      async (tx) => {
        for (const p of plans) {
          if (p.kind === "create") {
            const row = await tx.productImage.create({ data: { ...p.data, productId: p.productId, permission: "AWAITING_PERMISSION" }, select: { id: true } });
            logs.push({ action: "IMAGE_IMPORT", message: `${p.sku}: added ${p.data.imageType} image ${p.entryId} (awaiting permission)`, data: { imageId: row.id, entryId: p.entryId, sourceUrl: p.data.sourceUrl }, productId: p.productId, userId, batchId: batch.id });
          } else {
            // re-checked inside the transaction: only rows still awaiting permission are refreshed
            const r = await tx.productImage.updateMany({ where: { id: p.imageId, permission: "AWAITING_PERMISSION" }, data: p.data });
            if (r.count === 0) throw new Error(`${p.entryId}: image changed state during the import`);
            logs.push({ action: "IMAGE_IMPORT", message: `${p.sku}: refreshed ${p.entryId} (${p.fields.join(", ")})`, data: { imageId: p.imageId, entryId: p.entryId, ...p.data }, productId: p.productId, userId, batchId: batch.id });
          }
        }
      },
      { timeout: 60_000 },
    );
  } catch (e) {
    const message = errMsg(e);
    await writeLog(db, { level: "ERROR", action: "POWERTRONIC_IMAGE_IMPORT", message: `Image import rolled back: ${message}`, userId, batchId: batch.id });
    await finishBatch(db, batch.id, { succeeded: 0, failed: entries.length, total: entries.length });
    return { ok: false, error: `Image import failed and was rolled back: ${message}` };
  }
  for (const w of warnings) logs.push({ level: "WARN", action: "IMAGE_IMPORT", message: w, userId, batchId: batch.id });
  logs.push({ action: "POWERTRONIC_IMAGE_IMPORT", message: `Image manifest: ${created} created, ${updated} updated, ${skipped} skipped (${unchanged} unchanged, ${protectedRows} authorised/uploaded)`, userId, batchId: batch.id });
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, { succeeded: entries.length, failed: 0, total: entries.length });
  return { ok: true, created, updated, skipped, batchId: batch.id, warnings };
}

// ───────────────────────────────────────────── permission

/**
 * AUTHORIZED: from AWAITING_PERMISSION (or to update the evidence of an AUTHORIZED row); needs a note ≥ 10 chars.
 * AWAITING_PERMISSION (revoke): from AUTHORIZED, or from UPLOADED — the row disappears from the storefront at once,
 * url goes back to the source reference and publicId is kept (the Cloudinary copy is not deleted).
 */
export async function setPowertronicImagePermission(
  db: PrismaClient,
  imageId: string,
  input: { permission: "AUTHORIZED" | "AWAITING_PERMISSION"; note: string },
  userId: string | null,
): Promise<{ ok: true } | Fail> {
  const v = ptImagePermissionSchema.safeParse(input);
  if (!v.success) return { ok: false, error: formatManifestIssues(v.error) };
  const { permission, note } = v.data;
  const img = await ptImage(db, imageId);
  if (!img) return { ok: false, error: NOT_PT };
  const from = img.permission;
  const now = new Date();
  let data: Record<string, unknown>;

  if (permission === "AUTHORIZED") {
    if (from === "UPLOADED") return { ok: false, error: "This image is already uploaded and public. Revoke it first if the permission evidence changed." };
    if (from !== "AWAITING_PERMISSION" && from !== "AUTHORIZED") return { ok: false, error: `Images in state ${from} cannot be authorised here.` };
    if (!isOfficialPowertronicHost(img.sourceUrl)) return { ok: false, error: "Only images from racedynamics.com or powertronicecu.com can be authorised here." };
    data = { permission: "AUTHORIZED", permissionNote: note, permissionUpdatedAt: now };
  } else {
    if (from === "UPLOADED") {
      if (!img.sourceUrl) return { ok: false, error: "This image has no source URL to restore; it cannot be revoked here." };
      data = { permission: "AWAITING_PERMISSION", url: img.sourceUrl, permissionNote: note || "Permission revoked", permissionUpdatedAt: now };
    } else if (from === "AUTHORIZED" || from === "AWAITING_PERMISSION") {
      data = { permission: "AWAITING_PERMISSION", permissionNote: note || "Permission revoked", permissionUpdatedAt: now };
    } else {
      return { ok: false, error: `Images in state ${from} cannot be changed here.` };
    }
  }

  // conditional on the state we read, so a concurrent upload/revoke cannot be overwritten silently
  const r = await db.productImage.updateMany({ where: { id: img.id, permission: from }, data });
  if (r.count === 0) return { ok: false, error: "The image changed while you were editing it. Reload and try again." };
  await writeLog(db, {
    level: from === "UPLOADED" ? "WARN" : "INFO",
    action: "IMAGE_PERMISSION",
    message:
      from === "UPLOADED"
        ? `${img.product.sku}: revoked an uploaded image — hidden from the storefront (Cloudinary copy ${img.publicId ?? "?"} kept)`
        : `${img.product.sku}: image permission ${from} → ${permission}`,
    data: { imageId: img.id, from, to: permission, note, publicId: img.publicId },
    productId: img.productId,
    userId,
  });
  return { ok: true };
}

// ───────────────────────────────────────────── upload

/**
 * Copies AUTHORIZED images of the three RD products to Cloudinary (`onespot/products/<slug>`), one at a time,
 * 500 ms apart. The original file is uploaded unmodified. Only https sources on the official hosts are fetched.
 */
export async function uploadAuthorizedPowertronicImages(
  db: PrismaClient,
  imageIds: string[] | "all",
  userId: string | null,
): Promise<{ ok: true; attempted: number; uploaded: number; failed: number; errors: { imageId: string; error: string }[] } | Fail> {
  if (!cloudinaryConfigured()) {
    return { ok: false, error: "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET; images are never hotlinked or stored locally." };
  }
  const wanted = imageIds === "all" ? null : [...new Set(imageIds.filter((x) => typeof x === "string" && x.trim()))];
  if (wanted && wanted.length === 0) return { ok: false, error: "Select at least one image." };
  if (wanted && wanted.length > MAX_UPLOAD_IDS) return { ok: false, error: `Upload at most ${MAX_UPLOAD_IDS} images at a time.` };

  const products = await ptProducts(db);
  if (!products.length) return { ok: false, error: "The Race Dynamics PowerTRONIC products do not exist." };
  const images = await db.productImage.findMany({
    where: { permission: "AUTHORIZED", productId: { in: products.map((p) => p.id) }, ...(wanted ? { id: { in: wanted } } : {}) },
    include: { product: { select: { slug: true, sku: true } } },
    orderBy: [{ productId: "asc" }, { sortOrder: "asc" }],
  });

  const errors: { imageId: string; error: string }[] = [];
  if (wanted) {
    const found = new Set(images.map((i) => i.id));
    for (const id of wanted) if (!found.has(id)) errors.push({ imageId: id, error: "Not an authorised (not yet uploaded) PowerTRONIC image" });
  }
  const attempted = wanted ? wanted.length : images.length;
  if (!images.length) return { ok: true, attempted, uploaded: 0, failed: errors.length, errors };

  const batch = await startBatch(db, "IMAGE_UPLOAD", { userId, total: images.length, notes: "PowerTRONIC official images" });
  let uploaded = 0;
  let fetched = false;
  for (const img of images) {
    const origin = img.sourceUrl;
    if (!origin || !isOfficialPowertronicHost(origin)) {
      const error = origin ? "Source is not an https URL on racedynamics.com / powertronicecu.com" : "No source URL";
      errors.push({ imageId: img.id, error });
      await writeLog(db, { level: "ERROR", action: "IMAGE_UPLOAD", message: `${img.product.sku}: ${error}`, data: { imageId: img.id, sourceUrl: origin }, productId: img.productId, userId, batchId: batch.id });
      continue;
    }
    if (fetched) await sleep(UPLOAD_GAP_MS);
    fetched = true;
    try {
      const stored = await uploadFromUrl(origin, powertronicFolder(img.product.sku, img.ecuGeneration));
      // only if still AUTHORIZED: a revoke during the upload wins
      const r = await db.productImage.updateMany({
        where: { id: img.id, permission: "AUTHORIZED" },
        data: { url: stored.url, publicId: stored.publicId, width: stored.width ?? img.width, height: stored.height ?? img.height, format: stored.format, bytes: stored.bytes, contentHash: stored.contentHash, permission: "UPLOADED" },
      });
      if (r.count === 0) throw new Error(`Permission changed during the upload; Cloudinary copy ${stored.publicId} was not attached`);
      uploaded++;
      await writeLog(db, {
        action: "IMAGE_UPLOAD",
        message: `${img.product.sku}: uploaded original to Cloudinary (${stored.publicId})`,
        data: { imageId: img.id, sourceUrl: origin, publicId: stored.publicId, previousPublicId: img.publicId },
        productId: img.productId,
        userId,
        batchId: batch.id,
      });
    } catch (e) {
      const message = errMsg(e);
      errors.push({ imageId: img.id, error: message });
      await writeLog(db, { level: "ERROR", action: "IMAGE_UPLOAD", message: `${img.product.sku}: image upload failed: ${message}`, data: { imageId: img.id, sourceUrl: origin }, productId: img.productId, userId, batchId: batch.id });
    }
  }
  const failedHere = images.length - uploaded;
  await finishBatch(db, batch.id, { succeeded: uploaded, failed: failedHere, processed: images.length, total: images.length });
  return { ok: true, attempted, uploaded, failed: errors.length, errors: errors.slice(0, 50) };
}

// ───────────────────────────────────────────── metadata / delete

export async function updatePowertronicImageMeta(
  db: PrismaClient,
  imageId: string,
  input: { alt?: string; sortOrder?: number; imageType?: string | null },
  userId: string | null,
): Promise<{ ok: true } | Fail> {
  const v = ptImageMetaSchema.safeParse(input);
  if (!v.success) return { ok: false, error: formatManifestIssues(v.error) };
  const img = await ptImage(db, imageId);
  if (!img) return { ok: false, error: NOT_PT };
  const data: { alt?: string; sortOrder?: number; imageType?: ProductImageType | null } = {};
  if (v.data.alt !== undefined && v.data.alt !== img.alt) data.alt = v.data.alt;
  if (v.data.sortOrder !== undefined && v.data.sortOrder !== img.sortOrder) data.sortOrder = v.data.sortOrder;
  if (v.data.imageType !== undefined && v.data.imageType !== img.imageType) data.imageType = v.data.imageType;
  const fields = Object.keys(data);
  if (!fields.length) return { ok: true };
  await db.productImage.update({ where: { id: img.id }, data });
  await writeLog(db, {
    action: "IMAGE_META",
    message: `${img.product.sku}: image ${fields.join(", ")} updated`,
    data: { imageId: img.id, before: Object.fromEntries(fields.map((f) => [f, img[f as keyof typeof data]])), after: data },
    productId: img.productId,
    userId,
  });
  return { ok: true };
}

/** Deletes the DB record of a non-UPLOADED PowerTRONIC image. UPLOADED (public) rows must be revoked first. */
export async function deletePowertronicImageRecord(db: PrismaClient, imageId: string, userId: string | null): Promise<{ ok: true } | Fail> {
  const img = await ptImage(db, imageId);
  if (!img) return { ok: false, error: NOT_PT };
  if (img.permission === "UPLOADED") {
    return { ok: false, error: "This image is uploaded and visible on the storefront. Revoke its permission first (that hides it), then delete the record." };
  }
  const r = await db.productImage.deleteMany({ where: { id: img.id, permission: { not: "UPLOADED" } } });
  if (r.count === 0) return { ok: false, error: "The image changed while you were editing it. Reload and try again." };
  await writeLog(db, {
    level: "WARN",
    action: "IMAGE_DELETE",
    message: `${img.product.sku}: deleted ${img.permission} image record (a later manifest import re-adds it if it is still listed)`,
    data: { imageId: img.id, sourceUrl: img.sourceUrl, sourcePageUrl: img.sourcePageUrl, alt: img.alt, permission: img.permission, publicId: img.publicId },
    productId: img.productId,
    userId,
  });
  return { ok: true };
}
