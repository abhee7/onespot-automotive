"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { mediaAltSchema } from "@/validations/admin";
import { listMedia } from "@/services/admin/content";
import { destroyStoredFile } from "@/services/admin/storage";
import { fail, invalidId, validId, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin } from "./revalidate";

const ROLES = ["ADMIN", "STAFF"] as const;

export async function listMediaAction(folder?: string) {
  await requireRole([...ROLES]);
  return listMedia(typeof folder === "string" && folder.length <= 40 ? folder : undefined);
}

export async function updateMediaAltAction(id: string, input: { alt: string }): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const parsed = mediaAltSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    await db.mediaAsset.update({ where: { id }, data: { alt: nn(parsed.data.alt) } });
  } catch {
    return fail("Asset not found.");
  }
  revalidateAdmin("/admin/media");
  return { ok: true };
}

export async function deleteMediaAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const asset = await db.mediaAsset.findUnique({ where: { id } });
  if (!asset) return fail("Asset not found.");
  await destroyStoredFile(asset);
  await db.mediaAsset.delete({ where: { id } });
  revalidateAdmin("/admin/media");
  return { ok: true };
}
