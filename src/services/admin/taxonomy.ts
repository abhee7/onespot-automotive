import "server-only";
import { db } from "@/lib/db";
import { categoryTree } from "@/services/catalog-filters";

/** Main categories in display order, each followed by its subcategories. */
export async function listCategories() {
  const rows = await db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
  const toItem = (c: (typeof rows)[number], children: typeof rows, parentName: string | null) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    tagline: c.tagline ?? "",
    description: c.description ?? "",
    imageUrl: c.imageUrl ?? "",
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    parentId: c.parentId ?? "",
    parentName,
    /** products directly in this category */
    products: c._count.products,
    childProducts: children.reduce((n, s) => n + s._count.products, 0),
    children: children.length,
  });
  return categoryTree(rows).flatMap(({ row, children }) => [toItem(row, children, null), ...children.map((s) => toItem(s, [], row.name))]);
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
