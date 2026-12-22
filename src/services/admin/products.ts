import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { canPublishProduct } from "./catalogue/publish";
import { cloudinaryConfigured } from "./storage";
import { adminCategoryScope, categoryPath, categoryTree, fitsYearWhere } from "@/services/catalog-filters";
import type { ProductInput } from "@/validations/admin";
import { first, pageMeta, pageParam, type SearchParams } from "./util";

export async function listProducts(sp: SearchParams) {
  const q = first(sp.q);
  const category = first(sp.category);
  const brand = first(sp.brand);
  const status = first(sp.status);
  const stock = first(sp.stock);
  const bike = first(sp.bike);
  const yearRaw = Number.parseInt(first(sp.year) ?? "", 10);

  const where: Prisma.ProductWhereInput = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
    ];
  }
  if (category) where.category = adminCategoryScope(category);
  if (brand) where.brandId = brand === "none" ? null : brand;
  if (status === "active") where.isActive = true;
  if (status === "inactive") where.isActive = false;
  if (status === "DRAFT" || status === "NEEDS_REVIEW" || status === "PUBLISHED" || status === "ARCHIVED") where.status = status;
  const source = first(sp.source);
  if (source === "imported") where.sourceUrl = { not: null };
  if (source === "manual") where.sourceUrl = null;
  if (stock === "out") where.stock = { lte: 0 };
  if (stock === "low") where.stock = { gt: 0, lte: db.product.fields.lowStockThreshold };
  if (stock === "in") where.stock = { gt: db.product.fields.lowStockThreshold };

  if (bike) {
    // same year rule as the storefront; inactive motorcycles are included here
    const fit: Prisma.CompatibilityWhereInput = { motorcycle: { slug: bike } };
    if (yearRaw >= 1900 && yearRaw <= 2100) fit.AND = [fitsYearWhere(yearRaw)];
    where.compatibility = { some: fit };
  }

  const total = await db.product.count({ where });
  const meta = pageMeta(total, pageParam(sp.page));
  const rows = await db.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      name: true,
      slug: true,
      sku: true,
      price: true,
      compareAtPrice: true,
      stock: true,
      lowStockThreshold: true,
      isActive: true,
      isFeatured: true,
      status: true,
      priceApproved: true,
      sourceName: true,
      _count: { select: { compatibility: true, variants: true } },

      category: { select: { name: true } },
      brand: { select: { name: true } },
      images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
    },
  });
  return { items: rows, ...meta };
}

export async function getProductOptions() {
  const [categoryRows, brands, bikes] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parentId: true } }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.motorcycle.findMany({
      orderBy: [{ brand: { sortOrder: "asc" } }, { brand: { name: "asc" } }, { model: "asc" }],
      select: { id: true, model: true, slug: true, yearFrom: true, yearTo: true, brandId: true, brand: { select: { name: true } } },
    }),
  ]);
  const motorcycles = bikes.map((m) => ({ id: m.id, slug: m.slug, brandId: m.brandId, brandName: m.brand.name, model: m.model, yearFrom: m.yearFrom, yearTo: m.yearTo }));
  // subcategories follow their main category and read "Parent › Child"
  const categories = categoryTree(categoryRows).flatMap(({ row, children }) => [
    { id: row.id, name: row.name },
    ...children.map((c) => ({ id: c.id, name: categoryPath(c.name, row.name) })),
  ]);
  return { categories, brands, motorcycles };
}

export async function getProductForEdit(id: string): Promise<(ProductInput & { id: string }) | null> {
  const p = await db.product.findUnique({
    where: { id },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      compatibility: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!p) return null;
  const specsRaw = Array.isArray(p.specs) ? (p.specs as unknown[]) : [];
  const specs = specsRaw.flatMap((s) => {
    const r = s as { label?: unknown; value?: unknown };
    return typeof r?.label === "string" && typeof r?.value === "string" ? [{ label: r.label, value: r.value }] : [];
  });
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    categoryId: p.categoryId,
    brandId: p.brandId ?? "",
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    stock: p.stock,
    lowStockThreshold: p.lowStockThreshold,
    shortDescription: p.shortDescription,
    description: p.description,
    specs,
    features: p.features,
    tags: p.tags,
    isFeatured: p.isFeatured,
    isActive: p.isActive,
    images: p.images.map((i) => ({ id: i.id, url: i.url, alt: i.alt, permission: i.permission as string })),
    compatibility: p.compatibility.map((c) => ({
      id: c.id,
      source: c.source,
      evidence: c.evidence,
      motorcycleId: c.motorcycleId,
      yearFrom: c.yearFrom,
      yearTo: c.yearTo,
      notes: c.notes ?? "",
      verified: c.verified,
    })),
  };
}

/**
 * Extra, serialisable data for the edit page panels (status/publish, pricing, variants, provenance).
 * Without `showCost` the purchase cost never leaves the server, not even as a history row.
 */
export async function getProductPanels(id: string, { showCost }: { showCost: boolean }) {
  const p = await db.product.findUnique({
    where: { id },
    include: {
      variants: { orderBy: { position: "asc" } },
      images: { select: { permission: true } },
      priceChanges: { ...(showCost ? {} : { where: { field: { not: "purchaseCost" } } }), orderBy: { createdAt: "desc" }, take: 30, include: { user: { select: { name: true } }, variant: { select: { title: true } } } },
      sourceRecord: { select: { id: true, status: true } },
    },
  });
  if (!p) return null;
  const check = await canPublishProduct(db, id);
  const opts = (v: unknown): Record<string, string> => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, String(x)])) : {});
  return {
    status: p.status as "DRAFT" | "NEEDS_REVIEW" | "PUBLISHED" | "ARCHIVED",
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    purchaseCost: showCost ? p.purchaseCost : null,
    gstRatePercent: p.gstRatePercent,
    priceApproved: p.priceApproved,
    check,
    cloudinary: cloudinaryConfigured(),
    authorizedImages: p.images.filter((i) => i.permission === "AUTHORIZED").length,
    variants: p.variants.map((v) => ({
      id: v.id,
      title: v.title,
      options: opts(v.options),
      sku: v.sku ?? "",
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      stock: v.stock,
      isActive: v.isActive,
      sourcePrice: v.sourcePrice,
      isSource: !!v.sourceVariantId,
    })),
    source: p.sourceUrl
      ? {
          name: p.sourceName ?? "Source",
          url: p.sourceUrl,
          productId: p.sourceProductId,
          extractedAt: p.sourceExtractedAt ? p.sourceExtractedAt.toISOString() : null,
          descriptionHtml: p.sourceDescriptionHtml,
          price: p.sourcePrice,
          compareAtPrice: p.sourceCompareAtPrice,
          stagedId: p.sourceRecord?.id ?? null,
        }
      : null,
    priceHistory: p.priceChanges.map((c) => ({
      id: c.id,
      at: c.createdAt.toISOString(),
      field: c.field,
      oldValue: c.oldValue,
      newValue: c.newValue,
      note: c.note,
      by: c.user?.name ?? null,
      variant: c.variant?.title ?? null,
    })),
  };
}
