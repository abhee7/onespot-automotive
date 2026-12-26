"use server";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { canPublishProduct } from "@/services/admin/catalogue/publish";
import { enforcePublishRules, isFamilySku, setProductStatus } from "@/services/admin/powertronic-gate";
import { logPriceChanges } from "@/services/admin/pricing";
import { changedProductFields, productFieldRefusal, type ProductField } from "@/services/admin/product-fields";
import { isDefaultVariantTitle, syncVariantProductStock, variantLogNote } from "@/services/stock";
import { isAllowedImageUrl, productSchema, saveVariantsSchema, type ProductInput } from "@/validations/admin";
import type { z } from "zod";
import { isForeignKeyError, listingRefusal } from "./checks";
import { fail, invalidId, validId, isUniqueError, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

/** Form fields that the publish rules (pricing.canPublish) look at: editing one re-checks a published product. */
const PUBLISH_RULE_FIELDS: readonly ProductField[] = ["images", "description", "categoryId", "price"];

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
  await requirePermission("products.content");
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

/** Client-supplied `verified` is believed only from someone who may approve catalogue facts. */
function buildRelations(d: ProductInput, canVerify: boolean) {
  return {
    images: d.images.map((i, idx) => ({ id: i.id, url: i.url, alt: i.alt || d.name, sortOrder: idx })),
    compatibility: d.compatibility.map((c) => ({
      motorcycleId: c.motorcycleId,
      yearFrom: c.yearFrom,
      yearTo: c.yearTo,
      notes: nn(c.notes),
      verified: canVerify && c.verified,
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
  const me = await requirePermission("products.edit");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  if (d.stock !== 0 && !can(me.role, "inventory.edit")) return fail("Your account cannot set stock. Save the product with stock 0.", { stock: ["Leave at 0"] });
  if ((d.price !== 0 || d.compareAtPrice !== null) && !can(me.role, "products.price")) return fail("Your account cannot set prices. Save the product without a price.", { price: ["Leave at 0"] });
  const dup = await uniqueErrors(d.slug, d.sku);
  if (Object.keys(dup).length) return fail("Slug or SKU already exists.", dup);
  const cErr = await compatError(d.compatibility);
  if (cErr) return fail(cErr, { compatibility: [cErr] });
  const rel = buildRelations(d, can(me.role, "catalogue.approve"));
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
      await audit({ action: "PRODUCT_CREATE", actor: me, entity: "Product", entityId: p.id, summary: `Created product ${d.sku}`, data: { price: d.price, stock: d.stock } }, tx);
      return p;
    });
    revalidateAdmin("/admin", "/admin/products", "/admin/inventory");
    revalidateStore();
    return { ok: true, data: { id: created.id } };
  } catch (e) {
    if (isUniqueError(e)) return fail("Slug or SKU already exists.");
    await reportUnexpected("createProductAction", e);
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

/**
 * `openedStock` is the stock the form was loaded with: it tells an edited stock field from one that is merely old.
 * Only the fields that differ from what is stored are written, and each needs its own permission (product-fields.ts):
 * a content manager may change text and photos, but nothing else.
 */
export async function updateProductAction(id: string, input: ProductInput, openedStock: number): Promise<AdminResult> {
  const me = await requirePermission("products.content");
  if (!validId(id)) return invalidId();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const existing = await db.product.findUnique({
    where: { id },
    select: {
      name: true,
      slug: true,
      sku: true,
      categoryId: true,
      brandId: true,
      price: true,
      compareAtPrice: true,
      stock: true,
      lowStockThreshold: true,
      shortDescription: true,
      description: true,
      specs: true,
      features: true,
      tags: true,
      isFeatured: true,
      isActive: true,
      images: { orderBy: { sortOrder: "asc" }, select: { id: true, alt: true } },
      powertronicListing: { select: { id: true } },
      compatibility: { select: { motorcycleId: true, yearFrom: true, yearTo: true, notes: true } },
      _count: { select: { variants: true } },
    },
  });
  if (!existing) return fail("Product not found.");
  const fields = changedProductFields({ ...existing, hasVariants: existing._count.variants > 0 }, d, openedStock);
  const refused = productFieldRefusal(me.role, fields, !!existing.powertronicListing);
  if (refused) return fail(refused);
  if (!fields.length) return { ok: true };
  const has = (f: ProductField) => fields.includes(f);
  if (has("slug") || has("sku")) {
    const dup = await uniqueErrors(d.slug, d.sku, id);
    if (Object.keys(dup).length) return fail("Slug or SKU already exists.", dup);
  }
  if (has("compatibility")) {
    const cErr = await compatError(d.compatibility);
    if (cErr) return fail(cErr, { compatibility: [cErr] });
  }
  const rel = buildRelations(d, can(me.role, "catalogue.approve"));
  // only what this person changed: a stale form never puts back what someone else saved meanwhile
  const data = Object.fromEntries(Object.entries(scalar(d)).filter(([k]) => has(k as ProductField)));
  try {
    await db.$transaction(async (tx) => {
      // this write locks the row, so `now` cannot change again before the stock below is written
      const now = await tx.product.update({ where: { id }, data: { ...data, onespotEditedAt: new Date() }, select: { stock: true, _count: { select: { variants: true } } } });
      // Variant products keep stock per variant (Product.stock is their total), so the form's stock field is ignored for them.
      if (has("stock") && now._count.variants === 0 && d.stock !== now.stock) {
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
      let removedImages = 0;
      if (has("images")) {
        // images: keep existing rows (permission / source / Cloudinary data intact), only alt + order change
        const keepIds = rel.images.flatMap((i) => (i.id ? [i.id] : []));
        removedImages = (await tx.productImage.deleteMany({ where: { productId: id, id: { notIn: keepIds } } })).count;
        const owned = new Set((await tx.productImage.findMany({ where: { productId: id }, select: { id: true } })).map((r) => r.id));
        // rows that are not existing images of THIS product are new: their URL must pass the allow-list
        if (rel.images.some((i) => !(i.id && owned.has(i.id)) && !isAllowedImageUrl(i.url))) throw new Error("IMAGE_URL");
        for (const i of rel.images) {
          if (i.id && owned.has(i.id)) await tx.productImage.update({ where: { id: i.id }, data: { alt: i.alt, sortOrder: i.sortOrder } });
          else await tx.productImage.create({ data: { productId: id, url: i.url, alt: i.alt, sortOrder: i.sortOrder, permission: "UPLOADED" } });
        }
      }
      if (has("compatibility")) {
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
      }
      // an edited product must still satisfy the publish rules, or it goes back to draft
      let unpublished: string[] | undefined;
      if (existing.powertronicListing) {
        if (fields.some((f) => f !== "stock") || removedImages > 0) {
          await enforcePublishRules(tx, [existing.powertronicListing.id], { userId: me.id, note: "Listing edited in the product form" });
        }
      } else if (removedImages > 0 || fields.some((f) => PUBLISH_RULE_FIELDS.includes(f))) {
        // e.g. its last uploaded photo removed, or the description emptied: the shop must not keep showing it
        const row = await tx.product.findUnique({ where: { id }, select: { id: true, sku: true, status: true } });
        if (row?.status === "PUBLISHED") {
          const check = await canPublishProduct(tx, id);
          if (!check.ok) {
            await setProductStatus(tx, row, "DRAFT", null, { userId: me.id, note: "Edited in the product form" });
            unpublished = check.missing;
          }
        }
      }
      await audit(
        {
          action: "PRODUCT_UPDATE",
          actor: me,
          entity: "Product",
          entityId: id,
          summary: `Edited product ${existing.sku}: ${fields.join(", ")}`,
          data: {
            fields,
            ...(has("stock") ? { stockFrom: now.stock, stockTo: d.stock } : {}),
            ...(has("isActive") ? { activeTo: d.isActive } : {}),
            ...(unpublished ? { backToDraft: unpublished } : {}),
          },
        },
        tx,
      );
    });
    revalidateAdmin("/admin", "/admin/products", `/admin/products/${id}`, "/admin/inventory");
    revalidateStore();
    return { ok: true };
  } catch (e) {
    if (e instanceof StockMovedError) return e.result();
    if (isUniqueError(e)) return fail("Slug or SKU already exists.");
    if (e instanceof Error && e.message === "IMAGE_URL") return fail("An image URL is not allowed. Use an uploaded image or an images.unsplash.com / res.cloudinary.com URL.", { images: ["Image URL is not allowed"] });
    await reportUnexpected("updateProductAction", e);
    return fail("Could not save the product. Check the category, brand and motorcycle selections.");
  }
}

export async function toggleProductActiveAction(id: string, isActive: boolean): Promise<AdminResult> {
  const me = await requirePermission("products.publish");
  if (!validId(id)) return invalidId();
  const refused = await listingRefusal(me, id, isActive ? "switch on" : "switch off");
  if (refused) return refused;
  try {
    await db.$transaction(async (tx) => {
      const p = await tx.product.update({ where: { id }, data: { isActive: !!isActive }, select: { sku: true, powertronicListing: { select: { id: true } } } });
      if (p.powertronicListing) await enforcePublishRules(tx, [p.powertronicListing.id], { userId: me.id, note: "Switched on or off on the Products screen" });
      await audit({ action: "PRODUCT_ACTIVE", actor: me, entity: "Product", entityId: id, summary: `${isActive ? "Showed" : "Hid"} product ${p.sku}`, data: { activeTo: !!isActive } }, tx);
    });
  } catch (e) {
    await reportUnexpected("toggleProductActiveAction", e);
    return fail("Product not found.");
  }
  revalidateAdmin("/admin", "/admin/products", "/admin/inventory");
  revalidateStore();
  return { ok: true };
}

const KEEP_HISTORY = "This product has price or stock history or orders, so it cannot be deleted. Hide it instead: archive or unpublish it.";

export async function deleteProductAction(id: string): Promise<AdminResult> {
  const me = await requirePermission("products.delete");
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
    const kept = await db.$transaction(async (tx) => {
      const [prices, stock, orders] = await Promise.all([
        tx.priceChangeLog.count({ where: { productId: id } }),
        tx.inventoryLog.count({ where: { productId: id } }),
        tx.orderItem.count({ where: { productId: id } }),
      ]);
      if (prices + stock + orders > 0) return true;
      await audit({ action: "PRODUCT_DELETE", actor: me, severity: "WARNING", entity: "Product", entityId: id, summary: `Deleted product ${p.sku}` }, tx);
      await tx.product.delete({ where: { id } });
      return false;
    });
    if (kept) return fail(KEEP_HISTORY);
  } catch (e) {
    // history written between the count and the delete
    await reportUnexpected("deleteProductAction", e);
    return fail(isForeignKeyError(e) ? KEEP_HISTORY : "Could not delete this product.");
  }
  revalidateAdmin("/admin", "/admin/products", "/admin/inventory", "/admin/reviews", "/admin/enquiries");
  revalidateStore();
  return { ok: true };
}

type VariantsInput = z.infer<typeof saveVariantsSchema>;

/**
 * Saves variant title / SKU / options / stock / active (NOT prices — the client follows up with setPriceAction so every price
 * change is logged). Returns the variant ids in the order submitted (new rows get their new id).
 * A variant that was ever ordered cannot be removed (switch it off instead); removing one with stock logs the lost stock.
 */
export async function saveVariantsAction(input: VariantsInput): Promise<AdminResult<{ ids: string[] }>> {
  const me = await requirePermission("products.edit");
  const parsed = saveVariantsSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { productId, variants } = parsed.data;
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, sku: true, variants: { select: { id: true, sourceVariantId: true, stock: true, isActive: true } } },
  });
  if (!product) return fail("Product not found.");
  const refused = await listingRefusal(me, productId, "change the variants of");
  if (refused) return refused;
  const stored = new Map(product.variants.map((v) => [v.id, v]));
  for (const v of variants) if (v.id && !stored.has(v.id)) return fail("A variant does not belong to this product.");
  const keep = new Set(variants.flatMap((v) => (v.id ? [v.id] : [])));
  const removed = product.variants.filter((v) => !keep.has(v.id));
  if (removed.some((v) => v.sourceVariantId)) return fail("Imported (source) variants cannot be removed — set them inactive instead.");
  const stockEdited = removed.some((v) => v.stock > 0) || variants.some((v) => (v.id ? v.stock !== v.openedStock && v.stock !== stored.get(v.id)?.stock : v.stock !== 0));
  if (stockEdited && !can(me.role, "inventory.edit")) return fail("Your account cannot change stock. Nothing was saved.");
  const activeEdited = removed.length > 0 || variants.some((v) => (v.id ? v.isActive !== stored.get(v.id)?.isActive : v.isActive));
  if (activeEdited && !can(me.role, "products.publish")) return fail("Your account cannot add, remove or switch variants on or off. Nothing was saved.");
  const skus = variants.map((v) => v.sku.toLowerCase()).filter(Boolean);
  if (new Set(skus).size !== skus.length) return fail("Variant SKUs must be unique.");
  try {
    const ids = await db.$transaction(async (tx) => {
      if (removed.length) {
        const removedIds = removed.map((v) => v.id);
        // switching them off first locks them, so no checkout can add an order line before the count below
        await tx.productVariant.updateMany({ where: { id: { in: removedIds } }, data: { isActive: false } });
        if ((await tx.orderItem.count({ where: { variantId: { in: removedIds } } })) > 0) throw new Error("VARIANT_ORDERED");
        for (const id of removedIds) {
          const gone = await tx.productVariant.delete({ where: { id }, select: { title: true, stock: true } });
          if (gone.stock !== 0) {
            await tx.inventoryLog.create({
              data: { productId, change: -gone.stock, previousStock: gone.stock, newStock: 0, reason: "ADJUSTMENT", note: variantLogNote(gone.title, "Variant removed"), userId: me.id },
            });
          }
        }
      }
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
      await audit(
        { action: "PRODUCT_VARIANTS", actor: me, entity: "Product", entityId: productId, summary: `Saved variants of ${product.sku}`, data: { variants: variants.length, removed: removed.length, stockEdited } },
        tx,
      );
      return out;
    });
    revalidateAdmin("/admin", "/admin/products", `/admin/products/${productId}`, "/admin/inventory");
    revalidateStore();
    return { ok: true, data: { ids } };
  } catch (e) {
    if (e instanceof StockMovedError) return e.result();
    if (e instanceof Error && e.message === "VARIANT_ORDERED") return fail("A removed variant is part of past orders, so it cannot be removed. Switch it off instead. Nothing was saved.");
    if (isUniqueError(e)) return fail("A variant SKU is already used by another variant.");
    await reportUnexpected("saveVariantsAction", e);
    return fail("Could not save the variants.");
  }
}
