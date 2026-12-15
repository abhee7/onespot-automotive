"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import {
  brandSchema,
  categorySchema,
  type BrandInput,
  type CategoryInput,
} from "@/validations/admin";
import { fail, invalidId, validId, isUniqueError, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const ROLES = ["ADMIN", "STAFF"] as const;

// ───────────────────────── categories
/** Two levels at most. Returns the reason a category cannot be placed under this parent, or null. */
async function parentProblem(id: string | null, parentId: string): Promise<string | null> {
  if (parentId === id) return "A category cannot be its own parent.";
  const parent = await db.category.findUnique({ where: { id: parentId }, select: { parentId: true } });
  if (!parent) return "This parent category no longer exists.";
  if (parent.parentId) return "Choose a main category: a subcategory cannot have subcategories.";
  if (id && (await db.category.count({ where: { parentId: id } })) > 0) {
    return "This category has subcategories, so it must stay a main category.";
  }
  return null;
}

export async function saveCategoryAction(id: string | null, input: CategoryInput): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (id !== null && !validId(id)) return invalidId();
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const data = {
    name: d.name,
    slug: d.slug,
    tagline: nn(d.tagline),
    description: nn(d.description),
    imageUrl: nn(d.imageUrl),
    sortOrder: d.sortOrder,
    isActive: d.isActive,
    parentId: nn(d.parentId),
  };
  try {
    const problem = data.parentId ? await parentProblem(id, data.parentId) : null;
    if (problem) return fail(problem, { parentId: [problem] });
    if (id) await db.category.update({ where: { id }, data });
    else await db.category.create({ data });
  } catch (e) {
    if (isUniqueError(e)) return fail("A category with this name or slug already exists.", { name: ["Name or slug already in use"], slug: ["Name or slug already in use"] });
    return fail("Could not save the category.");
  }
  revalidateAdmin("/admin", "/admin/categories", "/admin/products");
  revalidateStore();
  return { ok: true };
}

export async function deleteCategoryAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const [count, children] = await Promise.all([
    db.product.count({ where: { categoryId: id } }),
    db.category.count({ where: { parentId: id } }),
  ]);
  if (count > 0) {
    return fail(`This category has ${count} product${count === 1 ? "" : "s"}. Move or delete them first.`);
  }
  if (children > 0) {
    return fail(`This category has ${children} ${children === 1 ? "subcategory" : "subcategories"}. Move or delete ${children === 1 ? "it" : "them"} first.`);
  }
  try {
    await db.category.delete({ where: { id } });
  } catch {
    return fail("Could not delete this category.");
  }
  revalidateAdmin("/admin/categories");
  revalidateStore();
  return { ok: true };
}

// ───────────────────────── brands
export async function saveBrandAction(id: string | null, input: BrandInput): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (id !== null && !validId(id)) return invalidId();
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const data = {
    name: d.name,
    slug: d.slug,
    description: nn(d.description),
    logoUrl: nn(d.logoUrl),
    website: nn(d.website),
    country: nn(d.country),
    sortOrder: d.sortOrder,
    isSample: d.isSample,
    isActive: d.isActive,
  };
  try {
    if (id) await db.brand.update({ where: { id }, data });
    else await db.brand.create({ data });
  } catch (e) {
    if (isUniqueError(e)) return fail("A brand with this name or slug already exists.", { name: ["Name or slug already in use"], slug: ["Name or slug already in use"] });
    return fail("Could not save the brand.");
  }
  revalidateAdmin("/admin/brands", "/admin/products");
  revalidateStore();
  return { ok: true };
}

export async function deleteBrandAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.brand.delete({ where: { id } }); // products keep existing (brand set to null)
  } catch {
    return fail("Could not delete this brand.");
  }
  revalidateAdmin("/admin/brands", "/admin/products");
  revalidateStore();
  return { ok: true };
}

