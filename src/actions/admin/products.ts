"use server";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { enforcePublishRules, isFamilySku } from "@/services/admin/powertronic-gate";
import { logPriceChanges } from "@/services/admin/pricing";
import { isDefaultVariantTitle, syncVariantProductStock, variantLogNote } from "@/services/stock";
import { isAllowedImageUrl, productSchema, saveVariantsSchema, type ProductInput } from "@/validations/admin";
import type { z } from "zod";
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
    images: d.images.map((i, idx) => ({ id: i.id, url: i.url, alt: i.alt || d.name, sortOrder: idx })),
    compatibility: d.compatibility.map((c) => ({
      motorcycleId: c.motorcycleId,
      yearFrom: c.yearFrom,
      yearTo: c.yearTo,
      notes: nn(c.notes),
      verified: c.verified,
    })),
  };
}

/**
 * Fields written by BOTH create and update. Prices are create-only: edits go through setPriceAction (logged + approval).
 * Stock is not here either: an update may only write it when the admin edited it (see updateProductAction).
 */
function scalar(d: ProductInput) {
  return {
    name: d.name,
    slug: d.slug,
    sku: d.sku,
    categoryId: d.categoryId,
    brandId: nn(d.brandId),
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
  // a new product has no existing image rows: every URL must pass the host allow-list (an arbitrary `id` must not bypass it)
  if (rel.images.some((i) => !isAllowedImageUrl(i.url))) return fail("Use an uploaded image (/uploads/\u2026), or an images.unsplash.com / res.cloudinary.com URL", { images: ["Image URL is not allowed"] });
  try {
    const created = await db.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          ...scalar(d),
          stock: d.stock,
          price: d.price,
          compareAtPrice: d.compareAtPrice,
          status: "DRAFT",
          priceApproved: false,
          onespotEditedAt: new Date(),
          isSample: false,
          images: { create: rel.images.map((i) => ({ url: i.url, alt: i.alt, sortOrder: i.sortOrder, permission: "UPLOADED" as const })) },
          compatibility: { create: rel.compatibility.map((c) => ({ ...c, source: "MANUAL" as const })) },
        },
        select: { id: true },
      });
      await logPriceChanges(tx, { productId: p.id, before: {}, after: { price: d.price, compareAtPrice: d.compareAtPrice }, userId: me.id, note: "Product created" });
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

/** Stock was edited in a form, but the stored stock is no longer what that form loaded. */
class StockMovedError extends Error {
  constructor(
    readonly stockNow: Record<string, number>,
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
  result() {
    return { ...fail(this.message, this.fieldErrors), stockNow: this.stockNow };
  }
}

/** `openedStock` is the stock the form was loaded with: it tells an edited stock field from one that is merely old. */
export async function updateProductAction(id: string, input: ProductInput, openedStock: number): Promise<AdminResult> {
  const me = await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const existing = await db.product.findUnique({ where: { id }, select: {
      name: true,
      powertronicListing: { select: { id: true } },
      compatibility: { select: { motorcycleId: true, yearFrom: true, yearTo: true } },
    },
  });
  if (!existing) return fail("Product not found.");
  const dup = await uniqueErrors(d.slug, d.sku, id);
  if (Object.keys(dup).length) return fail("Slug or SKU already exists.", dup);
  const cErr = await compatError(d.compatibility);
  if (cErr) return fail(cErr, { compatibility: [cErr] });
  const rel = buildRelations(d);
  try {
    await db.$transaction(async (tx) => {
      // this write locks the row, so `now` cannot change again before the stock below is written
      const now = await tx.product.update({ where: { id }, data: { ...scalar(d), onespotEditedAt: new Date() }, select: { stock: true, _count: { select: { variants: true } } } });
      // Variant products keep stock per variant (Product.stock is their total), so the form's stock field is ignored for them.
      if (now._count.variants === 0 && d.stock !== openedStock && d.stock !== now.stock) {
        if (now.stock !== openedStock) {
          throw new StockMovedError({ [id]: now.stock }, `Nothing was saved: stock changed to ${now.stock} while this form was open. Check the stock quantity, then save again.`, {
            stock: [`Stock is now ${now.stock}. Enter the correct quantity (${now.stock} leaves it as it is), then save again.`],
          });
        }
        await tx.product.update({ where: { id }, data: { stock: d.stock } });
        await tx.inventoryLog.create({
          data: { productId: id, change: d.stock - now.stock, previousStock: now.stock, newStock: d.stock, reason: "ADJUSTMENT", note: "Edited in product form", userId: me.id },
        });
      }
      // images: keep existing rows (permission / source / Cloudinary data intact), only alt + order change
      const keepIds = rel.images.flatMap((i) => (i.id ? [i.id] : []));
      const removedImages = await tx.productImage.deleteMany({ where: { productId: id, id: { notIn: keepIds } } });
      const owned = new Set((await tx.productImage.findMany({ where: { productId: id }, select: { id: true } })).map((r) => r.id));
      // rows that are not existing images of THIS product are new: their URL must pass the allow-list
      if (rel.images.some((i) => !(i.id && owned.has(i.id)) && !isAllowedImageUrl(i.url))) throw new Error("IMAGE_URL");
      for (const i of rel.images) {
        if (i.id && owned.has(i.id)) await tx.productImage.update({ where: { id: i.id }, data: { alt: i.alt, sortOrder: i.sortOrder } });
        else await tx.productImage.create({ data: { productId: id, url: i.url, alt: i.alt, sortOrder: i.sortOrder, permission: "UPLOADED" } });
      }
      // atomic replace: drop removed rows, upsert the rest by [productId, motorcycleId]
      await tx.compatibility.deleteMany({ where: { productId: id, motorcycleId: { notIn: rel.compatibility.map((c) => c.motorcycleId) } } });
      const oldRange = new Map(existing.compatibility.map((c) => [c.motorcycleId, c]));
      for (const c of rel.compatibility) {
        const { motorcycleId, verified, ...rest } = c;
        const old = oldRange.get(motorcycleId);
        // an exact year list ("2016-2021 & 2023") belongs to the range it was imported with; a new range replaces it
        const years = old && (old.yearFrom !== rest.yearFrom || old.yearTo !== rest.yearTo) ? { years: [] } : {};
        // existing rows keep their verified flag (changed via the per-row switch); new rows are MANUAL
        await tx.compatibility.upsert({
          where: { productId_motorcycleId: { productId: id, motorcycleId } },
          update: { ...rest, ...years },
          create: { ...rest, verified, productId: id, motorcycleId, source: "MANUAL" },
        });
      }
      // a listing that was renamed or lost a photo must still satisfy the publish rules, or it goes back to draft
      if (existing.powertronicListing && (existing.name !== d.name || removedImages.count > 0)) {
        await enforcePublishRules(tx, [existing.powertronicListing.id], { userId: me.id, note: "Listing edited in the product form" });
      }
    });
    revalidateAdmin("/admin", "/admin/products", `/admin/products/${id}`, "/admin/inventory");
    revalidateStore();
    return { ok: true };
  } catch (e) {
    if (e instanceof StockMovedError) return e.result();
    if (isUniqueError(e)) return fail("Slug or SKU already exists.");
    if (e instanceof Error && e.message === "IMAGE_URL") return fail("An image URL is not allowed. Use an uploaded image or an images.unsplash.com / res.cloudinary.com URL.", { images: ["Image URL is not allowed"] });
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
  const p = await db.product.findUnique({
    where: { id },
    select: { sku: true, powertronicListing: { select: { ref: true, modelName: true } }, _count: { select: { performanceFitments: true } } },
  });
  if (!p) return fail("Product not found.");
  if (isFamilySku(p.sku) || p._count.performanceFitments > 0) {
    return fail(`This product holds the motorcycle records of a whole ECU family (${p._count.performanceFitments} records), so it cannot be deleted.`);
  }
  if (p.powertronicListing) {
    const { ref, modelName } = p.powertronicListing;
    return fail(`This is the listing of motorcycle record ${ref ? `${ref} ` : ""}${modelName}, so it cannot be deleted. Unpublish or archive it instead.`);
  }
  try {
    await db.product.delete({ where: { id } });
  } catch {
    return fail("Could not delete this product.");
  }
  revalidateAdmin("/admin", "/admin/products", "/admin/inventory", "/admin/reviews", "/admin/enquiries");
  revalidateStore();
  return { ok: true };
}

type VariantsInput = z.infer<typeof saveVariantsSchema>;

/**
 * Saves variant title / SKU / options / stock / active (NOT prices — the client follows up with setPriceAction so every price
 * change is logged). Returns the variant ids in the order submitted (new rows get their new id).
 */
export async function saveVariantsAction(input: VariantsInput): Promise<AdminResult<{ ids: string[] }>> {
  const me = await requireRole([...ROLES]);
  const parsed = saveVariantsSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { productId, variants } = parsed.data;
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true, variants: { select: { id: true, sourceVariantId: true } } } });
  if (!product) return fail("Product not found.");
  const existing = new Set(product.variants.map((v) => v.id));
  for (const v of variants) if (v.id && !existing.has(v.id)) return fail("A variant does not belong to this product.");
  const keep = new Set(variants.flatMap((v) => (v.id ? [v.id] : [])));
  const removed = product.variants.filter((v) => !keep.has(v.id));
  if (removed.some((v) => v.sourceVariantId)) return fail("Imported (source) variants cannot be removed — set them inactive instead.");
  const skus = variants.map((v) => v.sku.toLowerCase()).filter(Boolean);
  if (new Set(skus).size !== skus.length) return fail("Variant SKUs must be unique.");
  try {
    const ids = await db.$transaction(async (tx) => {
      if (removed.length) await tx.productVariant.deleteMany({ where: { id: { in: removed.map((v) => v.id) } } });
      const out: string[] = [];
      const moved: { id: string; title: string; stock: number }[] = [];
      let position = 0;
      for (const v of variants) {
        const data = { title: v.title, sku: nn(v.sku), options: v.options as Prisma.InputJsonValue, isActive: v.isActive, position: position++ };
        let before = 0;
        let write = v.stock !== 0;
        if (v.id) {
          // this write locks the variant, so its stock cannot change again before it is written below
          before = (await tx.productVariant.update({ where: { id: v.id }, data, select: { stock: true } })).stock;
          write = v.stock !== v.openedStock && v.stock !== before;
          if (write && before !== v.openedStock) {
            moved.push({ id: v.id, title: v.title, stock: before });
            continue;
          }
          if (write) await tx.productVariant.update({ where: { id: v.id }, data: { stock: v.stock } });
          out.push(v.id);
        } else {
          const c = await tx.productVariant.create({ data: { ...data, stock: v.stock, productId }, select: { id: true } });
          out.push(c.id);
        }
        if (write) {
          await tx.inventoryLog.create({
            data: { productId, change: v.stock - before, previousStock: before, newStock: v.stock, reason: "ADJUSTMENT", note: variantLogNote(v.title, "Edited in Variants"), userId: me.id },
          });
        }
      }
      if (moved.length) {
        const list = moved.map((m) => `${isDefaultVariantTitle(m.title) ? "this product" : m.title}: ${m.stock}`).join(", ");
        throw new StockMovedError(Object.fromEntries(moved.map((m) => [m.id, m.stock])), `Nothing was saved: stock changed while this form was open (now ${list}). Check the stock numbers, then save again.`);
      }
      await tx.product.update({ where: { id: productId }, data: { onespotEditedAt: new Date() } });
      // Product.stock is the total of the active variants (0 when every variant was removed)
      if ((await syncVariantProductStock(tx, productId)) === null && removed.length) await tx.product.update({ where: { id: productId }, data: { stock: 0 } });
      return out;
    });
    revalidateAdmin("/admin", "/admin/products", `/admin/products/${productId}`, "/admin/inventory");
    revalidateStore();
    return { ok: true, data: { ids } };
  } catch (e) {
    if (e instanceof StockMovedError) return e.result();
    if (isUniqueError(e)) return fail("A variant SKU is already used by another variant.");
    return fail("Could not save the variants.");
  }
}
