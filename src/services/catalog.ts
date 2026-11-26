import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type {
  BikeBrandDTO,
  BikeModelDTO,
  BikeSelectionDTO,
  FitmentDTO,
  BrandDTO,
  CategoryDTO,
  ImageDTO,
  ModificationDTO,
  MotorcycleOption,
  ProductCardDTO,
  ProductDetailDTO,
  ProductFilters,
  ProductListResult,
  ReviewDTO,
} from "@/types";

// ───────────────────────────────────────────────────────────── helpers

const cardInclude = {
  images: { orderBy: { sortOrder: "asc" }, take: 2 },
  category: { select: { name: true, slug: true } },
  brand: { select: { name: true, slug: true } },
} satisfies Prisma.ProductInclude;

type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

async function ratingsFor(productIds: string[]) {
  if (productIds.length === 0) return new Map<string, { average: number; count: number }>();
  const rows = await db.review.groupBy({
    by: ["productId"],
    where: { productId: { in: productIds }, isApproved: true },
    _avg: { rating: true },
    _count: { _all: true },
  });
  return new Map(
    rows
      .filter((r) => r.productId)
      .map((r) => [r.productId as string, { average: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count._all }]),
  );
}

function toCard(p: CardRow, ratings: Map<string, { average: number; count: number }>): ProductCardDTO {
  const [first, second] = p.images;
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    stock: p.stock,
    lowStockThreshold: p.lowStockThreshold,
    isFeatured: p.isFeatured,
    isSample: p.isSample,
    image: first ? { url: first.url, alt: first.alt } : null,
    hoverImage: second ? { url: second.url, alt: second.alt } : null,
    category: p.category,
    brand: p.brand,
    rating: ratings.get(p.id) ?? null,
  };
}

async function toCards(rows: CardRow[]): Promise<ProductCardDTO[]> {
  const ratings = await ratingsFor(rows.map((r) => r.id));
  return rows.map((r) => toCard(r, ratings));
}

function toReview(r: Prisma.ReviewGetPayload<{ include: { product: { select: { name: true; slug: true } } } }>): ReviewDTO {
  return {
    id: r.id,
    authorName: r.authorName,
    authorCity: r.authorCity,
    rating: r.rating,
    title: r.title,
    body: r.body,
    isSample: r.isSample,
    createdAt: r.createdAt.toISOString(),
    product: r.product,
  };
}

// ───────────────────────────────────────────────────────────── categories & brands

export const getCategories = cache(async (): Promise<CategoryDTO[]> => {
  const rows = await db.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { products: { where: { isActive: true } } } } },
  });
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    tagline: c.tagline,
    description: c.description,
    imageUrl: c.imageUrl,
    productCount: c._count.products,
  }));
});

export const getCategoryBySlug = cache(async (slug: string): Promise<CategoryDTO | null> => {
  const all = await getCategories();
  return all.find((c) => c.slug === slug) ?? null;
});

export const getBrands = cache(async (): Promise<BrandDTO[]> => {
  const rows = await db.brand.findMany({
    where: { isActive: true },
    orderBy: [{ isSample: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: { where: { isActive: true } } } } },
  });
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    description: b.description,
    logoUrl: b.logoUrl,
    website: b.website,
    country: b.country,
    sortOrder: b.sortOrder,
    isSample: b.isSample,
    productCount: b._count.products,
  }));
});

/** "Brands we deal in": real (non-sample), active brands that have a logo, in admin display order. */
export async function getBrandWall(): Promise<BrandDTO[]> {
  const all = await getBrands();
  return all.filter((b) => !b.isSample && !!b.logoUrl);
}

export async function getBrandBySlug(slug: string): Promise<BrandDTO | null> {
  const all = await getBrands();
  return all.find((b) => b.slug === slug) ?? null;
}

export const getMotorcycleOptions = cache(async (): Promise<MotorcycleOption[]> => {
  const rows = await db.motorcycle.findMany({
    where: { isActive: true, brand: { isActive: true } },
    include: { brand: { select: { name: true } } },
    orderBy: [{ brand: { sortOrder: "asc" } }, { model: "asc" }],
  });
  const byMake = new Map<string, MotorcycleOption>();
  for (const m of rows) {
    const make = m.brand.name;
    const entry = byMake.get(make) ?? { make, models: [] };
    entry.models.push({ slug: m.slug, model: m.model, yearFrom: m.yearFrom, yearTo: m.yearTo });
    byMake.set(make, entry);
  }
  return [...byMake.values()];
});

// ───────────────────────────────────────────────────────────── shop by bike

/** Expanded model years, newest first (yearTo null = still in production → current year). */
export function modelYears(yearFrom: number, yearTo: number | null): number[] {
  const end = Math.max(yearFrom, yearTo ?? new Date().getFullYear());
  return Array.from({ length: end - yearFrom + 1 }, (_, i) => end - i);
}

/**
 * Compatibility predicate: the product lists this motorcycle AND (when a year is given)
 * its fitment year range covers that year. Null bounds inherit the motorcycle's own range,
 * which the caller has already validated the year against.
 */
export function fitmentWhere(motorcycleSlug: string, year?: number): Prisma.CompatibilityWhereInput {
  const where: Prisma.CompatibilityWhereInput = { motorcycle: { slug: motorcycleSlug } };
  if (year != null) {
    where.AND = [
      { OR: [{ yearFrom: null }, { yearFrom: { lte: year } }] },
      { OR: [{ yearTo: null }, { yearTo: { gte: year } }] },
    ];
  }
  return where;
}

const bikeModelInclude = {
  _count: { select: { compatibility: { where: { product: { isActive: true } } } } },
} satisfies Prisma.MotorcycleInclude;

function toBikeModel(m: Prisma.MotorcycleGetPayload<{ include: typeof bikeModelInclude }>): BikeModelDTO {
  return {
    id: m.id,
    slug: m.slug,
    modelSlug: m.modelSlug,
    model: m.model,
    segment: m.segment,
    engineCc: m.engineCc,
    imageUrl: m.imageUrl,
    yearFrom: m.yearFrom,
    yearTo: m.yearTo,
    years: modelYears(m.yearFrom, m.yearTo),
    productCount: m._count.compatibility,
  };
}

/** All active motorcycle brands with their active models (for the bike selector). */
export const getBikeBrands = cache(async (): Promise<BikeBrandDTO[]> => {
  const rows = await db.motorcycleBrand.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      motorcycles: { where: { isActive: true }, orderBy: { model: "asc" }, include: bikeModelInclude },
    },
  });
  return rows
    .filter((b) => b.motorcycles.length > 0)
    .map((b) => ({ id: b.id, name: b.name, slug: b.slug, country: b.country, models: b.motorcycles.map(toBikeModel) }));
});

/** Resolves /shop-by-bike/[brand]/[model]/[year]. Returns null for unknown bikes or out-of-range years. */
export const getBikeSelection = cache(
  async (brandSlug: string, modelSlug: string, year: number): Promise<BikeSelectionDTO | null> => {
    if (!Number.isInteger(year)) return null;
    const m = await db.motorcycle.findFirst({
      where: { modelSlug, isActive: true, brand: { slug: brandSlug, isActive: true } },
      include: { ...bikeModelInclude, brand: true },
    });
    if (!m) return null;
    const model = toBikeModel(m);
    if (!model.years.includes(year)) return null;
    return { brand: { name: m.brand.name, slug: m.brand.slug, country: m.brand.country }, model, year };
  },
);

/** Category facets for a bike + year (only categories that have fitting products). */
export async function getBikeCategoryFacets(
  motorcycleSlug: string,
  year: number,
): Promise<{ slug: string; name: string; count: number }[]> {
  const rows = await db.product.findMany({
    where: { isActive: true, compatibility: { some: fitmentWhere(motorcycleSlug, year) } },
    select: { category: { select: { slug: true, name: true, sortOrder: true } } },
  });
  const map = new Map<string, { slug: string; name: string; count: number; sortOrder: number }>();
  for (const { category: c } of rows) {
    const e = map.get(c.slug) ?? { slug: c.slug, name: c.name, count: 0, sortOrder: c.sortOrder };
    e.count += 1;
    map.set(c.slug, e);
  }
  return [...map.values()].sort((a, b) => a.sortOrder - b.sortOrder).map(({ slug, name, count }) => ({ slug, name, count }));
}

// ───────────────────────────────────────────────────────────── products

export async function getProducts(filters: ProductFilters = {}): Promise<ProductListResult> {
  const perPage = Math.min(Math.max(filters.perPage ?? 12, 1), 48);
  const page = Math.max(filters.page ?? 1, 1);

  const where: Prisma.ProductWhereInput = { isActive: true };
  const and: Prisma.ProductWhereInput[] = [];

  if (filters.q?.trim()) {
    const q = filters.q.trim();
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { shortDescription: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { tags: { has: q.toLowerCase() } },
        { brand: { name: { contains: q, mode: "insensitive" } } },
        { category: { name: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  if (filters.category?.length) and.push({ category: { slug: { in: filters.category } } });
  if (filters.brand?.length) and.push({ brand: { slug: { in: filters.brand } } });
  if (filters.minPrice != null) and.push({ price: { gte: filters.minPrice } });
  if (filters.maxPrice != null) and.push({ price: { lte: filters.maxPrice } });
  if (filters.availability === "in-stock") and.push({ stock: { gt: 0 } });
  if (filters.availability === "out-of-stock") and.push({ stock: { lte: 0 } });
  if (filters.bike) and.push({ compatibility: { some: fitmentWhere(filters.bike, filters.year) } });
  if (and.length) where.AND = and;

  const orderBy: Prisma.ProductOrderByWithRelationInput[] = (() => {
    switch (filters.sort) {
      case "newest":
        return [{ createdAt: "desc" }];
      case "price-asc":
        return [{ price: "asc" }];
      case "price-desc":
        return [{ price: "desc" }];
      case "popular":
        return [{ salesCount: "desc" }];
      case "name":
        return [{ name: "asc" }];
      default:
        return [{ isFeatured: "desc" }, { salesCount: "desc" }];
    }
  })();

  const [total, rows, bounds] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, orderBy, include: cardInclude, skip: (page - 1) * perPage, take: perPage }),
    db.product.aggregate({ where: { isActive: true }, _min: { price: true }, _max: { price: true } }),
  ]);

  return {
    items: await toCards(rows),
    total,
    page,
    perPage,
    pageCount: Math.max(1, Math.ceil(total / perPage)),
    priceBounds: { min: bounds._min.price ?? 0, max: bounds._max.price ?? 0 },
  };
}

export async function getFeaturedProducts(limit = 8): Promise<ProductCardDTO[]> {
  const rows = await db.product.findMany({
    where: { isActive: true, isFeatured: true },
    orderBy: { salesCount: "desc" },
    include: cardInclude,
    take: limit,
  });
  return toCards(rows);
}

export async function getBestSellers(limit = 8): Promise<ProductCardDTO[]> {
  const rows = await db.product.findMany({
    where: { isActive: true },
    orderBy: { salesCount: "desc" },
    include: cardInclude,
    take: limit,
  });
  return toCards(rows);
}

export async function searchProducts(q: string, limit = 6): Promise<ProductCardDTO[]> {
  if (!q.trim()) return [];
  const res = await getProducts({ q, perPage: limit, sort: "popular" });
  return res.items;
}

export const getProductBySlug = cache(async (slug: string): Promise<ProductDetailDTO | null> => {
  const p = await db.product.findFirst({
    where: { slug, isActive: true },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      category: { select: { name: true, slug: true } },
      brand: { select: { name: true, slug: true } },
      compatibility: {
        include: { motorcycle: { include: { brand: { select: { name: true, slug: true, sortOrder: true } } } } },
      },
      reviews: {
        where: { isApproved: true },
        orderBy: { createdAt: "desc" },
        include: { product: { select: { name: true, slug: true } } },
      },
    },
  });
  if (!p) return null;

  const ratings = await ratingsFor([p.id]);
  const card = toCard({ ...p, images: p.images.slice(0, 2) }, ratings);
  const fitment: FitmentDTO[] = p.compatibility
    .filter((c) => c.motorcycle.isActive)
    .sort(
      (a, b) =>
        a.motorcycle.brand.sortOrder - b.motorcycle.brand.sortOrder || a.motorcycle.model.localeCompare(b.motorcycle.model),
    )
    .map((c) => ({
      motorcycleSlug: c.motorcycle.slug,
      brandName: c.motorcycle.brand.name,
      brandSlug: c.motorcycle.brand.slug,
      model: c.motorcycle.model,
      modelSlug: c.motorcycle.modelSlug,
      yearFrom: c.yearFrom ?? c.motorcycle.yearFrom,
      yearTo: c.yearTo ?? c.motorcycle.yearTo,
      notes: c.notes,
      verified: c.verified,
    }));
  const specs = Array.isArray(p.specs)
    ? (p.specs as unknown[]).filter(
        (s): s is { label: string; value: string } =>
          typeof s === "object" && s !== null && "label" in s && "value" in s,
      )
    : [];

  return {
    ...card,
    shortDescription: p.shortDescription,
    description: p.description,
    specs,
    features: p.features,
    tags: p.tags,
    images: p.images.map((i): ImageDTO => ({ url: i.url, alt: i.alt })),
    compatibility: fitment.map((f) => ({
      make: f.brandName,
      model: f.model,
      yearFrom: f.yearFrom,
      yearTo: f.yearTo,
      notes: f.notes,
      verified: f.verified,
    })),
    fitment,
    reviews: p.reviews.map(toReview),
  };
});

export async function getRelatedProducts(product: { id: string; category: { slug: string } }, limit = 4): Promise<ProductCardDTO[]> {
  const rows = await db.product.findMany({
    where: { isActive: true, id: { not: product.id }, category: { slug: product.category.slug } },
    orderBy: { salesCount: "desc" },
    include: cardInclude,
    take: limit,
  });
  if (rows.length < limit) {
    const extra = await db.product.findMany({
      where: { isActive: true, id: { notIn: [product.id, ...rows.map((r) => r.id)] } },
      orderBy: { isFeatured: "desc" },
      include: cardInclude,
      take: limit - rows.length,
    });
    rows.push(...extra);
  }
  return toCards(rows);
}

export async function getProductSlugs(): Promise<string[]> {
  const rows = await db.product.findMany({ where: { isActive: true }, select: { slug: true } });
  return rows.map((r) => r.slug);
}

// ───────────────────────────────────────────────────────────── showcase

export async function getModifications(opts: { featuredOnly?: boolean; limit?: number } = {}): Promise<ModificationDTO[]> {
  const rows = await db.modification.findMany({
    where: { isPublished: true, ...(opts.featuredOnly ? { isFeatured: true } : {}) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: { images: { orderBy: { sortOrder: "asc" } } },
    take: opts.limit,
  });
  return rows.map((m) => ({
    id: m.id,
    title: m.title,
    slug: m.slug,
    bikeMake: m.bikeMake,
    bikeModel: m.bikeModel,
    buildType: m.buildType,
    summary: m.summary,
    description: m.description,
    coverImage: m.coverImage,
    images: m.images.map((i) => ({ url: i.url, alt: i.alt })),
    partsUsed: m.partsUsed,
    durationDays: m.durationDays,
    isFeatured: m.isFeatured,
    isSample: m.isSample,
  }));
}

export const getModificationBySlug = cache(async (slug: string): Promise<ModificationDTO | null> => {
  const all = await getModifications();
  return all.find((m) => m.slug === slug) ?? null;
});

export async function getReviews(opts: { limit?: number; storeOnly?: boolean } = {}): Promise<ReviewDTO[]> {
  const rows = await db.review.findMany({
    where: { isApproved: true, ...(opts.storeOnly ? { productId: null } : {}) },
    orderBy: [{ rating: "desc" }, { createdAt: "desc" }],
    include: { product: { select: { name: true, slug: true } } },
    take: opts.limit,
  });
  return rows.map(toReview);
}

/** Instagram-style gallery: modification + gallery media images, de-duplicated. */
export async function getGalleryImages(limit = 9): Promise<ImageDTO[]> {
  const [mods, media] = await Promise.all([
    db.modificationImage.findMany({ orderBy: { createdAt: "desc" }, take: limit * 2 }),
    db.mediaAsset.findMany({ where: { folder: "gallery" }, orderBy: { createdAt: "desc" }, take: limit }),
  ]);
  const seen = new Set<string>();
  const out: ImageDTO[] = [];
  for (const img of [...media.map((m) => ({ url: m.url, alt: m.alt ?? "Onespot gallery image" })), ...mods]) {
    const key = img.url.split("?")[0];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ url: img.url, alt: img.alt });
    if (out.length >= limit) break;
  }
  return out;
}
