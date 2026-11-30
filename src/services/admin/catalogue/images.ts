import "server-only";
// Copies AUTHORIZED source images into Onespot's Cloudinary storage. Sequential and polite (500 ms apart).
// No local-file fallback and no hotlinking: without Cloudinary the call returns a clear error.
import type { PrismaClient } from "../../../generated/prisma/client";
import { cloudinaryConfigured, uploadFromUrl } from "../storage";
import { finishBatch, startBatch, writeLog } from "./logs";
import { stripShopifyImageSize } from "./normalise";

export type ImageUploadResult =
  | { ok: false; error: string }
  | { ok: true; batchId: string; attempted: number; uploaded: number; failed: number; errors: { imageId: string; error: string }[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function uploadAuthorizedImages(db: PrismaClient, productIds: string[] | "all", userId?: string | null): Promise<ImageUploadResult> {
  if (!cloudinaryConfigured()) {
    return { ok: false, error: "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET; images are never hotlinked or stored locally." };
  }
  const images = await db.productImage.findMany({
    where: {
      permission: "AUTHORIZED",
      ...(productIds === "all" ? { product: { sourceRecord: { isNot: null } } } : { productId: { in: productIds } }),
    },
    include: { product: { select: { id: true, slug: true, sourceRecord: { select: { id: true, source: { select: { imagesAuthorized: true } } } } } } },
    orderBy: [{ productId: "asc" }, { sortOrder: "asc" }],
  });
  const batch = await startBatch(db, "IMAGE_UPLOAD", { userId, total: images.length });
  const errors: { imageId: string; error: string }[] = [];
  let uploaded = 0;
  let first = true;

  for (const img of images) {
    const src = img.product.sourceRecord?.source;
    const origin = img.sourceUrl;
    if (!src?.imagesAuthorized || !origin) {
      errors.push({ imageId: img.id, error: src?.imagesAuthorized ? "No source URL" : "Source is not authorised for images" });
      continue;
    }
    if (!first) await sleep(500);
    first = false;
    try {
      const stored = await uploadFromUrl(stripShopifyImageSize(origin), `products/${img.product.slug}`);
      await db.productImage.update({
        where: { id: img.id },
        data: { url: stored.url, publicId: stored.publicId, width: stored.width ?? img.width, height: stored.height ?? img.height, permission: "UPLOADED" },
      });
      uploaded++;
      await writeLog(db, { action: "IMAGE_UPLOAD", message: `Uploaded image to Cloudinary (${stored.publicId})`, productId: img.productId, sourceProductId: img.product.sourceRecord?.id ?? null, userId, batchId: batch.id });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      errors.push({ imageId: img.id, error: message });
      await writeLog(db, { level: "ERROR", action: "IMAGE_UPLOAD", message: `Image upload failed: ${message}`, data: { imageId: img.id, sourceUrl: origin }, productId: img.productId, userId, batchId: batch.id });
    }
  }
  await finishBatch(db, batch.id, { succeeded: uploaded, failed: errors.length, processed: images.length, total: images.length });
  return { ok: true, batchId: batch.id, attempted: images.length, uploaded, failed: errors.length, errors: errors.slice(0, 50) };
}
