import "server-only";
import { db } from "@/lib/db";
import type { ModificationInput } from "@/validations/admin";
import { first, pageMeta, pageParam, type SearchParams } from "./util";

// ───────── modifications
export async function listModifications() {
  const rows = await db.modification.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { images: true } } },
  });
  return rows.map((m) => ({
    id: m.id,
    title: m.title,
    slug: m.slug,
    bike: `${m.bikeMake} ${m.bikeModel}`,
    buildType: m.buildType,
    coverImage: m.coverImage,
    isFeatured: m.isFeatured,
    isPublished: m.isPublished,
    sortOrder: m.sortOrder,
    images: m._count.images,
  }));
}

export async function getModificationForEdit(id: string): Promise<(ModificationInput & { id: string }) | null> {
  const m = await db.modification.findUnique({ where: { id }, include: { images: { orderBy: { sortOrder: "asc" } } } });
  if (!m) return null;
  return {
    id: m.id,
    title: m.title,
    slug: m.slug,
    bikeMake: m.bikeMake,
    bikeModel: m.bikeModel,
    buildType: m.buildType,
    summary: m.summary,
    description: m.description,
    coverImage: m.coverImage,
    partsUsed: m.partsUsed,
    durationDays: m.durationDays,
    isFeatured: m.isFeatured,
    isPublished: m.isPublished,
    sortOrder: m.sortOrder,
    images: m.images.map((i) => ({ url: i.url, alt: i.alt })),
  };
}

// ───────── reviews
export async function listReviews(sp: SearchParams) {
  const q = first(sp.q);
  const state = first(sp.state);
  const where: import("@/generated/prisma/client").Prisma.ReviewWhereInput = {};
  if (q) {
    where.OR = [
      { authorName: { contains: q, mode: "insensitive" } },
      { body: { contains: q, mode: "insensitive" } },
      { product: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (state === "approved") where.isApproved = true;
  if (state === "hidden") where.isApproved = false;
  const total = await db.review.count({ where });
  const meta = pageMeta(total, pageParam(sp.page));
  const rows = await db.review.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: meta.skip,
    take: meta.take,
    include: { product: { select: { id: true, name: true } } },
  });
  const items = rows.map((r) => ({
    id: r.id,
    productId: r.productId ?? "",
    productName: r.product?.name ?? null,
    authorName: r.authorName,
    authorCity: r.authorCity ?? "",
    rating: r.rating,
    title: r.title ?? "",
    body: r.body,
    isSample: r.isSample,
    isApproved: r.isApproved,
    createdAt: r.createdAt,
  }));
  return { items, ...meta };
}

export async function listProductOptions() {
  return db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
}

// ───────── media
export async function listMedia(folder?: string) {
  const rows = await db.mediaAsset.findMany({
    where: folder && folder !== "all" ? { folder } : undefined,
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return rows.map((m) => ({
    id: m.id,
    url: m.url,
    alt: m.alt ?? "",
    folder: m.folder,
    provider: m.provider,
    bytes: m.bytes,
    width: m.width,
    height: m.height,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function listMediaFolders() {
  const rows = await db.mediaAsset.groupBy({ by: ["folder"], _count: { _all: true } });
  return rows.map((r) => ({ folder: r.folder, count: r._count._all })).sort((a, b) => a.folder.localeCompare(b.folder));
}

// ───────── settings
export async function getSettingsForEdit() {
  const s = await db.storeSetting.findUnique({ where: { id: "default" } });
  return {
    businessName: s?.businessName ?? "Onespot Automotive",
    tagline: s?.tagline ?? "",
    description: s?.description ?? "",
    logoUrl: s?.logoUrl ?? "",
    phone: s?.phone ?? "",
    whatsappNumber: s?.whatsappNumber ?? "",
    email: s?.email ?? "",
    addressLine: s?.addressLine ?? "",
    city: s?.city ?? "Pune",
    state: s?.state ?? "Maharashtra",
    businessHours: s?.businessHours ?? "",
    instagramUrl: s?.instagramUrl ?? "",
    facebookUrl: s?.facebookUrl ?? "",
    youtubeUrl: s?.youtubeUrl ?? "",
    announcement: s?.announcement ?? "",
    announcementEnabled: s?.announcementEnabled ?? true,
    shippingFlatFee: s?.shippingFlatFee ?? 149,
    freeShippingThreshold: s?.freeShippingThreshold ?? 4999,
    demoMode: s?.demoMode ?? true,
  };
}

export async function getAccountInfo(userId: string) {
  return db.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, role: true, lastLoginAt: true, createdAt: true },
  });
}
