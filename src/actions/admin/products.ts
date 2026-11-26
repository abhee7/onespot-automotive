"use server";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { productSchema, type ProductInput } from "@/validations/admin";
import { fail, invalidId, validId, isUniqueError, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const ROLES = ["ADMIN", "STAFF"] as const;

/** Validates each fitment row against the model's own production range (null bounds inherit it). */
async function compatError(rows: ProductInput["compatibility"]): Promise<string | null> {
  if (!rows.length) return null;
  const bikes = await db.motorcycle.findMany({ where: { id: { in: rows.map((r) => r.motorcycleId) } }, select: { id: true, model: true, yearFrom: true, yearTo: true } });
  const nowYear = new Date().getFullYear();
  for (const r of rows) {
    const m = bikes.find((b) => b.id === r.motorcycleId);
    if (!m) return "One of the selected motorcycles no longer exists.";
    const end = Math.max(m.yearFrom, m.yearTo ?? nowYear);
    for (const y of [r.yearFrom, r.yearTo]) {
      if (y != null && (y < m.yearFrom || y > end)) return `${m.model}: years must be within ${m.yearFrom}\u2013${m.yearTo ?? "present"}.`;
    }
    if (r.yearFrom != null && r.yearTo != null && r.yearFrom > r.yearTo) return `${m.model}: "from" year is after the "to" year.`;
  }
  return null;
}

async function uniqueErrors(slug: string, sku: string, excludeId?: string) {
  const [s, k] = await Promise.all([
    db.product.findFirst({ where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) }, select: { id: true } }),
    db.product.findFirst({ where: { sku: { equals: sku, mode: "insensitive" }, ...(excludeId ? { id: { not: excludeId } } : {}) }, select: { id: true } }),
  ]);
  const errs: Record<string, string[]> = {};
  if (s) errs.slug = ["This slug is already used by another product"];
  if (k) errs.sku = ["This SKU is already used by another product"];
  return errs;
}

export async function checkProductUniqueAction(field: "slug" | "sku", value: string, excludeId?: string): Promise<{ available: boolean }> {
  await requireRole([...ROLES]);
  if ((field !== "slug" && field !== "sku") || typeof value !== "string" || value.length > 200) return { available: false };
  if (excludeId !== undefined && !validId(excludeId)) return { available: false };
  const v = value.trim();
  if (!v) return { available: true };
  const hit =
    field === "slug"
      ? await db.product.findFirst({ where: { slug: v, ...(excludeId ? { id: { not: excludeId } } : {}) }, select: { id: true } })
      : await db.product.findFirst({ where: { sku: { equals: v, mode: "insensitive" }, ...(excludeId ? { id: { not: excludeId } } : {}) }, select: { id: true } });
  return { available: !hit };
}

function buildRelations(d: ProductInput) {
  return {
    images: d.images.map((i, idx) => ({ url: i.url, alt: i.alt || d.name, sortOrder: idx })),
    compatibility: d.compatibility.map((c) => ({
      motorcycleId: c.motorcycleId,
      yearFrom: c.yearFrom,
      yearTo: c.yearTo,
      notes: nn(c.notes),
      verified: c.verified,
    })),
  };
}

function scalar(d: ProductInput) {
  return {
    name: d.name,
    slug: d.slug,
    sku: d.sku,
    categoryId: d.categoryId,
    brandId: nn(d.brandId),
    price: d.price,
    compareAtPrice: d.compareAtPrice,
    stock: d.stock,
    lowStockThreshold: d.lowStockThreshold,
    shortDescription: d.shortDescription,
    description: d.description,
    specs: d.specs as unknown as Prisma.InputJsonValue,
    features: d.features,
    tags: d.tags,
    isFeatured: d.isFeatured,
    isActive: d.isActive,
  };
}

export async function createProductAction(input: ProductInput): Promise<AdminResult<{ id: string }>> {
  const me = await requireRole([...ROLES]);
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const dup = await uniqueErrors(d.slug, d.sku);
  if (Object.keys(dup).length) return fail("Slug or SKU already exists.", dup);
  const cErr = await compatError(d.compatibility);
  if (cErr) return fail(cErr, { compatibility: [cErr] });
  const rel = buildRelations(d);
  try {
    const created = await db.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: { ...scalar(d), isSample: false, images: { create: rel.images }, compatibility: { create: rel.compatibility } },
        select: { id: true },
      });
      if (d.stock > 0) {
        await tx.inventoryLog.create({
          data: { productId: p.id, change: d.stock, previousStock: 0, newStock: d.stock, reason: "INITIAL", note: "Product created", userId: me.id },
        });
      }
      return p;
    });
    revalidateAdmin("/admin", "/admin/products", "/admin/inventory");
    revalidateStore();
    return { ok: true, data: { id: created.id } };
  } catch (e) {
    if (isUniqueError(e)) return fail("Slug or SKU already exists.");
    return fail("Could not create the product. Check the category, brand and motorcycle selections.");
  }
}

export async function updateProductAction(id: string, input: ProductInput): Promise<AdminResult> {
  const me = await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const existing = await db.product.findUnique({ where: { id }, select: { stock: true } });
  if (!existing) return fail("Product not found.");
  const dup = await uniqueErrors(d.slug, d.sku, id);
  if (Object.keys(dup).length) return fail("Slug or SKU already exists.", dup);
  const cErr = await compatError(d.compatibility);
  if (cErr) return fail(cErr, { compatibility: [cErr] });
  const rel = buildRelations(d);
  try {
    await db.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: scalar(d) });
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.productImage.createMany({ data: rel.images.map((i) => ({ ...i, productId: id })) });
      // atomic replace: drop removed rows, upsert the rest by [productId, motorcycleId]
      await tx.compatibility.deleteMany({ where: { productId: id, motorcycleId: { notIn: rel.compatibility.map((c) => c.motorcycleId) } } });
      for (const c of rel.compatibility) {
        const { motorcycleId, ...rest } = c;
        await tx.compatibility.upsert({
          where: { productId_motorcycleId: { productId: id, motorcycleId } },
          update: rest,
          create: { ...rest, productId: id, motorcycleId },
        });
      }
      if (existing.stock !== d.stock) {
        await tx.inventoryLog.create({
          data: {
            productId: id,
            change: d.stock - existing.stock,
            previousStock: existing.stock,
            newStock: d.stock,
            reason: "ADJUSTMENT",
            note: "Edited in product form",
            userId: me.id,
          },
        });
      }
    });
    revalidateAdmin("/admin", "/admin/products", `/admin/products/${id}`, "/admin/inventory");
    revalidateStore();
    return { ok: true };
  } catch (e) {
    if (isUniqueError(e)) return fail("Slug or SKU already exists.");
    return fail("Could not save the product. Check the category, brand and motorcycle selections.");
  }
}

export async function toggleProductActiveAction(id: string, isActive: boolean): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.product.update({ where: { id }, data: { isActive: !!isActive } });
  } catch {
    return fail("Product not found.");
  }
  revalidateAdmin("/admin", "/admin/products", "/admin/inventory");
  revalidateStore();
  return { ok: true };
}

export async function deleteProductAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.product.delete({ where: { id } });
  } catch {
    return fail("Could not delete this product.");
  }
  revalidateAdmin("/admin", "/admin/products", "/admin/inventory", "/admin/reviews", "/admin/enquiries");
  revalidateStore();
  return { ok: true };
}


