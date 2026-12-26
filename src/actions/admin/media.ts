"use server";

import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { mediaAltSchema } from "@/validations/admin";
import { listMedia } from "@/services/admin/content";
import { destroyStoredFile } from "@/services/admin/storage";
import { fail, invalidId, validId, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin } from "./revalidate";

export async function listMediaAction(folder?: string) {
  await requirePermission("media.view");
  return listMedia(typeof folder === "string" && folder.length <= 40 ? folder : undefined);
}

export async function updateMediaAltAction(id: string, input: { alt: string }): Promise<AdminResult> {
  const me = await requirePermission("media.upload");
  if (!validId(id)) return invalidId();
  const parsed = mediaAltSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    await db.mediaAsset.update({ where: { id }, data: { alt: nn(parsed.data.alt) } });
  } catch (e) {
    await reportUnexpected("updateMediaAltAction", e);
    return fail("Asset not found.");
  }
  await audit({ action: "MEDIA_UPDATE", actor: me, entity: "MediaAsset", entityId: id, summary: "Alt text changed" });
  revalidateAdmin("/admin/media");
  return { ok: true };
}

/** Every place that shows a stored image by its address. Returns the places that still use this one. */
async function imageUses(url: string, publicId: string | null): Promise<string[]> {
  const [products, categories, brands, bikeBrands, bikes, covers, builds, settings, orders] = await Promise.all([
    db.productImage.count({ where: { OR: [{ url }, ...(publicId ? [{ publicId }] : [])] } }),
    db.category.count({ where: { imageUrl: url } }),
    db.brand.count({ where: { logoUrl: url } }),
    db.motorcycleBrand.count({ where: { logoUrl: url } }),
    db.motorcycle.count({ where: { imageUrl: url } }),
    db.modification.count({ where: { coverImage: url } }),
    db.modificationImage.count({ where: { url } }),
    db.storeSetting.count({ where: { logoUrl: url } }),
    db.orderItem.count({ where: { imageUrl: url } }),
  ]);
  const uses: [number, string][] = [
    [products, "product photos"],
    [categories, "categories"],
    [brands, "brand logos"],
    [bikeBrands, "motorcycle brand logos"],
    [bikes, "motorcycle models"],
    [covers + builds, "modification builds"],
    [settings, "the store logo"],
    [orders, "past orders"],
  ];
  return uses.filter(([n]) => n > 0).map(([n, what]) => (what === "the store logo" ? what : `${n} ${what}`));
}

/** Refused while the image is still shown anywhere. The record goes first, so a failed file removal never leaves a broken link. */
export async function deleteMediaAction(id: string): Promise<AdminResult> {
  const me = await requirePermission("media.delete");
  if (!validId(id)) return invalidId();
  const asset = await db.mediaAsset.findUnique({ where: { id } });
  if (!asset) return fail("Asset not found.");
  const uses = await imageUses(asset.url, asset.publicId);
  if (uses.length) return fail(`This image is still used by ${uses.join(", ")}. Replace it there first.`);
  try {
    await db.$transaction(async (tx) => {
      await tx.mediaAsset.delete({ where: { id } });
      await audit({ action: "MEDIA_DELETE", actor: me, severity: "WARNING", entity: "MediaAsset", entityId: id, summary: `Deleted image from ${asset.folder}` }, tx);
    });
  } catch (e) {
    await reportUnexpected("deleteMediaAction", e);
    return fail("Asset not found.");
  }
  await destroyStoredFile(asset);
  revalidateAdmin("/admin/media");
  return { ok: true };
}
