import "server-only";
import { db } from "@/lib/db";

export async function listCategories() {
  const rows = await db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    tagline: c.tagline ?? "",
    description: c.description ?? "",
    imageUrl: c.imageUrl ?? "",
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    products: c._count.products,
  }));
}

export async function listBrands() {
  const rows = await db.brand.findMany({
    orderBy: [{ isSample: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    description: b.description ?? "",
    logoUrl: b.logoUrl ?? "",
    website: b.website ?? "",
    country: b.country ?? "",
    sortOrder: b.sortOrder,
    isSample: b.isSample,
    isActive: b.isActive,
    products: b._count.products,
  }));
}
