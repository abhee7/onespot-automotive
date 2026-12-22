import "server-only";
// Copies AUTHORIZED source images into Onespot's Cloudinary storage. Sequential and polite (500 ms apart).
// No local-file fallback and no hotlinking: without Cloudinary the call returns a clear error.
// The same photo is stored once: rows with the same source address, or the same file content, share one Cloudinary asset.
import { errorText } from "@/services/admin/error-text";
import type { PrismaClient } from "../../../generated/prisma/client";
import { LINES } from "../../../lib/ecu/families";
import { cloudinaryConfigured, downloadRemoteImage, storeRemoteImage } from "../storage";
import { finishBatch, startBatch, writeLog, writeLogs } from "./logs";
import { stripShopifyImageSize } from "./normalise";

export type ImageUploadResult =
  | { ok: false; error: string }
  | {
      ok: true;
      batchId: string;
      attempted: number;
      /** image rows that now have a stored photo */
      uploaded: number;
      /** rows that reused a photo already in Cloudinary instead of uploading it again */
      reused: number;
      failed: number;
      /** rows of the same products still waiting for permission (never uploaded) */
      pendingPermission: number;
      errors: { imageId: string; error: string }[];
    };

type Stored = { url: string; publicId: string | null; width: number | null; height: number | null; format: string | null; bytes: number | null; contentHash: string | null };
const STORED = { url: true, publicId: true, width: true, height: true, format: true, bytes: true, contentHash: true } as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function uploadAuthorizedImages(db: PrismaClient, productIds: string[] | "all", userId?: string | null): Promise<ImageUploadResult> {
  if (!cloudinaryConfigured()) {
    return { ok: false, error: "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET; images are never hotlinked or stored locally." };
  }
  // "all" covers authorised sources only: PowerTRONIC accessory photos have their own upload workflow
  const scope = productIds === "all" ? { product: { sourceRecord: { is: { source: { imagesAuthorized: true } } } } } : { productId: { in: productIds } };
  const [images, pendingPermission] = await Promise.all([
    db.productImage.findMany({
      where: { permission: "AUTHORIZED", ...scope },
      include: {
        product: { select: { id: true, slug: true, powertronicListing: { select: { productLine: true } }, sourceRecord: { select: { id: true, source: { select: { imagesAuthorized: true } } } } } },
      },
      orderBy: [{ productId: "asc" }, { sortOrder: "asc" }],
    }),
    db.productImage.count({ where: { permission: "AWAITING_PERMISSION", ...(productIds === "all" ? { product: { sourceRecord: { isNot: null } } } : { productId: { in: productIds } }) } }),
  ]);
  const batch = await startBatch(db, "IMAGE_UPLOAD", { userId, total: images.length });
  const errors: { imageId: string; error: string }[] = [];
  let uploaded = 0;
  let reused = 0;

  // one download per distinct source address
  const groups = new Map<string, typeof images>();
  for (const img of images) {
    const src = img.product.sourceRecord?.source;
    if (!src?.imagesAuthorized || !img.sourceUrl) {
      errors.push({ imageId: img.id, error: src?.imagesAuthorized ? "No source URL" : "Source is not authorised for images" });
      continue;
    }
    groups.set(img.sourceUrl, [...(groups.get(img.sourceUrl) ?? []), img]);
  }

  let first = true;
  for (const [origin, rows] of groups) {
    const head = rows[0];
    try {
      let stored: Stored | null = await db.productImage.findFirst({ where: { sourceUrl: origin, permission: "UPLOADED", publicId: { not: null } }, select: STORED });
      let isReuse = !!stored;
      if (!stored) {
        if (!first) await sleep(500);
        first = false;
        const file = await downloadRemoteImage(stripShopifyImageSize(origin));
        stored = await db.productImage.findFirst({ where: { contentHash: file.contentHash, permission: "UPLOADED", publicId: { not: null } }, select: STORED });
        isReuse = !!stored;
        if (!stored) {
          const line = head.product.powertronicListing?.productLine;
          stored = await storeRemoteImage(file.buf, file.mime, line ? LINES[line].imageFolder : `products/${head.product.slug}`);
        }
      }
      const s = stored;
      await db.productImage.updateMany({
        where: { id: { in: rows.map((r) => r.id) }, permission: "AUTHORIZED" }, // permission may have been withdrawn while this ran
        data: { url: s.url, publicId: s.publicId, width: s.width, height: s.height, format: s.format, bytes: s.bytes, contentHash: s.contentHash, permission: "UPLOADED" },
      });
      uploaded += rows.length;
      reused += isReuse ? rows.length : rows.length - 1;
      await writeLogs(
        db,
        rows.map((img, i) => ({
          action: "IMAGE_UPLOAD",
          message: !isReuse && i === 0 ? `Uploaded image to Cloudinary (${s.publicId})` : `Used the copy already in Cloudinary (${s.publicId})`,
          productId: img.productId,
          sourceProductId: img.product.sourceRecord?.id ?? null,
          userId,
          batchId: batch.id,
        })),
      );
    } catch (e) {
      const message = errorText(e); // no database or driver details on the admin screen
      for (const img of rows) errors.push({ imageId: img.id, error: message });
      await writeLog(db, { level: "ERROR", action: "IMAGE_UPLOAD", message: `Image upload failed: ${message}`, data: { imageIds: rows.map((r) => r.id), sourceUrl: origin }, productId: head.productId, userId, batchId: batch.id });
    }
  }
  await finishBatch(db, batch.id, {
    succeeded: uploaded,
    failed: errors.length,
    processed: images.length,
    total: images.length,
    notes: `${uploaded - reused} uploaded, ${reused} shared an existing copy, ${pendingPermission} waiting for permission, ${errors.length} failed`,
  });
  return { ok: true, batchId: batch.id, attempted: images.length, uploaded, reused, failed: errors.length, pendingPermission, errors: errors.slice(0, 50) };
}