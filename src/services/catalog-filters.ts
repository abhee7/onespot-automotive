// Category-tree and model-year rules shared by the storefront and the admin. Pure (query fragments and array helpers),
// so every list, count and filter answers "what belongs to this category" and "does this year fit" the same way.
// Categories have two levels: main categories and their subcategories. A product sits in exactly one category.
import type { Prisma } from "@/generated/prisma/client";

/** A subcategory is public only while its main category is public too. */
export const publicCategoryWhere = {
  isActive: true,
  OR: [{ parentId: null }, { parent: { isActive: true } }],
} satisfies Prisma.CategoryWhereInput;

/** Storefront: the given categories plus their public subcategories. Each product matches once, however many slugs are given. */
export function categoryScope(slugs: string[]): Prisma.CategoryWhereInput {
  return { AND: [publicCategoryWhere, { OR: [{ slug: { in: slugs } }, { parent: { slug: { in: slugs } } }] }] };
}

/** Admin: one category plus all of its subcategories, hidden ones included. */
export function adminCategoryScope(id: string): Prisma.CategoryWhereInput {
  return { OR: [{ id }, { parentId: id }] };
}

type TreeRow = { id: string; parentId?: string | null };

/**
 * Nests subcategories under their main category, keeping the incoming order at both levels.
 * Rows whose parent is not in the list are dropped: the caller passes active rows, so that parent is hidden.
 */
export function categoryTree<T extends TreeRow>(rows: T[]): { row: T; children: T[] }[] {
  return rows.filter((r) => !r.parentId).map((row) => ({ row, children: rows.filter((c) => c.parentId === row.id) }));
}

/** "Performance Accessories › ECU & Fuel Management" */
export const categoryPath = (name: string, parentName?: string | null) => (parentName ? `${parentName} › ${name}` : name);

/**
 * Does a compatibility row cover this model year? An exact list of years ("2016-2021 & 2023") decides when there is one;
 * otherwise the range does, where an open bound inherits the motorcycle's own range.
 */
export function fitsYearWhere(year: number): Prisma.CompatibilityWhereInput {
  return {
    OR: [
      { years: { has: year } },
      {
        years: { isEmpty: true },
        AND: [{ OR: [{ yearFrom: null }, { yearFrom: { lte: year } }] }, { OR: [{ yearTo: null }, { yearTo: { gte: year } }] }],
      },
    ],
  };
}
