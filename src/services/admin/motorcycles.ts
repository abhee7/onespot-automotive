import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { first, type SearchParams } from "./util";

export async function listMotorcycleBrands() {
  const rows = await db.motorcycleBrand.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { motorcycles: true } } },
  });
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    country: b.country ?? "",
    sortOrder: b.sortOrder,
    isActive: b.isActive,
    models: b._count.motorcycles,
  }));
}

export async function listMotorcycleModels(sp: SearchParams) {
  const q = first(sp.q);
  const brand = first(sp.brand);
  const segment = first(sp.segment);
  const status = first(sp.status);
  const where: Prisma.MotorcycleWhereInput = {};
  if (q) where.OR = [{ model: { contains: q, mode: "insensitive" } }, { brand: { name: { contains: q, mode: "insensitive" } } }];
  if (brand) where.brandId = brand;
  if (segment) where.segment = segment;
  if (status === "active") where.isActive = true;
  if (status === "inactive") where.isActive = false;
  // rows the importer created inactive: confirm production years, then activate
  if (status === "review") {
    where.isActive = false;
    where.compatibility = { some: { source: "IMPORTED" } };
  }
  const rows = await db.motorcycle.findMany({
    where,
    orderBy: [{ brand: { sortOrder: "asc" } }, { brand: { name: "asc" } }, { model: "asc" }],
    include: { brand: { select: { name: true } }, _count: { select: { compatibility: true } }, compatibility: { where: { source: "IMPORTED" }, take: 1, select: { id: true } } },
  });
  return rows.map((m) => ({
    id: m.id,
    brandId: m.brandId,
    brandName: m.brand.name,
    model: m.model,
    modelSlug: m.modelSlug,
    slug: m.slug,
    yearFrom: m.yearFrom,
    yearTo: m.yearTo,
    segment: m.segment ?? "",
    engineCc: m.engineCc,
    imageUrl: m.imageUrl ?? "",
    isActive: m.isActive,
    products: m._count.compatibility,
    needsReview: !m.isActive && m.compatibility.length > 0,
  }));
}

export async function listSegments() {
  const rows = await db.motorcycle.findMany({ where: { segment: { not: null } }, distinct: ["segment"], select: { segment: true }, orderBy: { segment: "asc" } });
  return rows.map((r) => r.segment as string);
}

export async function listBikeFilterOptions() {
  const brands = await db.motorcycleBrand.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, motorcycles: { orderBy: { model: "asc" }, select: { slug: true, model: true, yearFrom: true, yearTo: true } } },
  });
  return brands;
}

