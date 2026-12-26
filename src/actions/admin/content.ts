"use server";

import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import {
  modificationSchema,
  reviewSchema,
  type ModificationInput,
  type ReviewInput,
} from "@/validations/admin";
import { fail, invalidId, validId, isUniqueError, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

// ───────────────────────── modifications
export async function saveModificationAction(id: string | null, input: ModificationInput): Promise<AdminResult<{ id: string }>> {
  const me = await requirePermission("content.edit");
  if (id !== null && !validId(id)) return invalidId();
  const parsed = modificationSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const scalar = {
    title: d.title,
    slug: d.slug,
    bikeMake: d.bikeMake,
    bikeModel: d.bikeModel,
    buildType: d.buildType,
    summary: d.summary,
    description: d.description,
    coverImage: d.coverImage,
    partsUsed: d.partsUsed,
    durationDays: d.durationDays,
    isFeatured: d.isFeatured,
    isPublished: d.isPublished,
    sortOrder: d.sortOrder,
  };
  const images = d.images.map((i, idx) => ({ url: i.url, alt: i.alt || d.title, sortOrder: idx }));
  try {
    const saved = await db.$transaction(async (tx) => {
      if (id) {
        await tx.modification.update({ where: { id }, data: scalar });
        await tx.modificationImage.deleteMany({ where: { modificationId: id } });
        await tx.modificationImage.createMany({ data: images.map((i) => ({ ...i, modificationId: id })) });
        return { id };
      }
      return tx.modification.create({ data: { ...scalar, isSample: false, images: { create: images } }, select: { id: true } });
    });
    await audit({ action: id ? "MODIFICATION_UPDATE" : "MODIFICATION_CREATE", actor: me, entity: "Modification", entityId: saved.id, summary: `${id ? "Edited" : "Created"} build ${d.slug}`, data: { published: d.isPublished } });
    revalidateAdmin("/admin/modifications");
    revalidateStore();
    return { ok: true, data: { id: saved.id } };
  } catch (e) {
    if (isUniqueError(e)) return fail("This slug is already in use.", { slug: ["This slug is already used by another build"] });
    await reportUnexpected("saveModificationAction", e);
    return fail("Could not save the modification.");
  }
}

export async function deleteModificationAction(id: string): Promise<AdminResult> {
  const me = await requirePermission("content.edit");
  if (!validId(id)) return invalidId();
  try {
    await db.$transaction(async (tx) => {
      const m = await tx.modification.delete({ where: { id }, select: { slug: true } });
      await audit({ action: "MODIFICATION_DELETE", actor: me, severity: "WARNING", entity: "Modification", entityId: id, summary: `Deleted build ${m.slug}` }, tx);
    });
  } catch (e) {
    await reportUnexpected("deleteModificationAction", e);
    return fail("Could not delete this modification.");
  }
  revalidateAdmin("/admin/modifications");
  revalidateStore();
  return { ok: true };
}

// ───────────────────────── reviews
export async function saveReviewAction(id: string | null, input: ReviewInput): Promise<AdminResult> {
  const me = await requirePermission("reviews.manage");
  if (id !== null && !validId(id)) return invalidId();
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const data = {
    productId: nn(d.productId),
    authorName: d.authorName,
    authorCity: nn(d.authorCity),
    rating: d.rating,
    title: nn(d.title),
    body: d.body,
    isSample: d.isSample,
    isApproved: d.isApproved,
  };
  try {
    const saved = id ? await db.review.update({ where: { id }, data, select: { id: true } }) : await db.review.create({ data, select: { id: true } });
    await audit({ action: id ? "REVIEW_UPDATE" : "REVIEW_CREATE", actor: me, entity: "Review", entityId: saved.id, summary: `${id ? "Edited" : "Added"} a review`, data: { approved: d.isApproved } });
  } catch (e) {
    await reportUnexpected("saveReviewAction", e);
    return fail("Could not save the review.");
  }
  revalidateAdmin("/admin/reviews");
  revalidateStore();
  return { ok: true };
}

export async function toggleReviewApprovedAction(id: string, isApproved: boolean): Promise<AdminResult> {
  const me = await requirePermission("reviews.manage");
  if (!validId(id)) return invalidId();
  try {
    await db.review.update({ where: { id }, data: { isApproved: !!isApproved } });
    await audit({ action: "REVIEW_APPROVAL", actor: me, entity: "Review", entityId: id, summary: `Review ${isApproved ? "approved" : "hidden"}` });
  } catch (e) {
    await reportUnexpected("toggleReviewApprovedAction", e);
    return fail("Review not found.");
  }
  revalidateAdmin("/admin/reviews");
  revalidateStore();
  return { ok: true };
}

export async function deleteReviewAction(id: string): Promise<AdminResult> {
  const me = await requirePermission("reviews.manage");
  if (!validId(id)) return invalidId();
  try {
    await db.$transaction(async (tx) => {
      await tx.review.delete({ where: { id } });
      await audit({ action: "REVIEW_DELETE", actor: me, severity: "WARNING", entity: "Review", entityId: id, summary: "Deleted a review" }, tx);
    });
  } catch (e) {
    await reportUnexpected("deleteReviewAction", e);
    return fail("Could not delete this review.");
  }
  revalidateAdmin("/admin/reviews");
  revalidateStore();
  return { ok: true };
}
