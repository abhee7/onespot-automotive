"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import {
  modificationSchema,
  reviewSchema,
  type ModificationInput,
  type ReviewInput,
} from "@/validations/admin";
import { fail, invalidId, validId, isUniqueError, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const ROLES = ["ADMIN", "STAFF"] as const;

// ───────────────────────── modifications
export async function saveModificationAction(id: string | null, input: ModificationInput): Promise<AdminResult<{ id: string }>> {
  await requireRole([...ROLES]);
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
    revalidateAdmin("/admin/modifications");
    revalidateStore();
    return { ok: true, data: { id: saved.id } };
  } catch (e) {
    if (isUniqueError(e)) return fail("This slug is already in use.", { slug: ["This slug is already used by another build"] });
    return fail("Could not save the modification.");
  }
}

export async function deleteModificationAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.modification.delete({ where: { id } });
  } catch {
    return fail("Could not delete this modification.");
  }
  revalidateAdmin("/admin/modifications");
  revalidateStore();
  return { ok: true };
}

// ───────────────────────── reviews
export async function saveReviewAction(id: string | null, input: ReviewInput): Promise<AdminResult> {
  await requireRole([...ROLES]);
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
    if (id) await db.review.update({ where: { id }, data });
    else await db.review.create({ data });
  } catch {
    return fail("Could not save the review.");
  }
  revalidateAdmin("/admin/reviews");
  revalidateStore();
  return { ok: true };
}

export async function toggleReviewApprovedAction(id: string, isApproved: boolean): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.review.update({ where: { id }, data: { isApproved: !!isApproved } });
  } catch {
    return fail("Review not found.");
  }
  revalidateAdmin("/admin/reviews");
  revalidateStore();
  return { ok: true };
}

export async function deleteReviewAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.review.delete({ where: { id } });
  } catch {
    return fail("Could not delete this review.");
  }
  revalidateAdmin("/admin/reviews");
  revalidateStore();
  return { ok: true };
}
