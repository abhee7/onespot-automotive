import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { customerGeneration, selectListingGallery } from "@/lib/powertronic/constants";
import { isSuppliedToOrder } from "@/lib/supply";
import { isAllowedImageUrl } from "@/validations/admin";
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
  ProductOptionDTO,
  ProductVariantDTO,
  ReviewDTO,
} from "@/types";
import { categoryScope, categoryTree, fitsYearWhere, publicCategoryWhere } from "./catalog-filters";
import { publicImageWhere, publicProductWhere, purchasableVariantWhere } from "./visibility";

// Visibility rules live in ./visibility (shared with checkout). Every public query below goes
// through `publicProductWhere`.
export { publicProductWhere, purchasableVariantWhere };

// ───────────────────────────────────────────────────────────── helpers

const cardInclude = {
  images: { where: publicImageWhere, orderBy: { sortOrder: "asc" }, take: 2, select: { url: true, alt: true } },
  variants: {
    where: purchasableVariantWhere,
    orderBy: [{ position: "asc" }, { price: "asc" }],
    select: { id: true, title: true, sku: true, price: true, compareAtPrice: true, stock: true },
  },
  category: { select: { name: true, slug: true } },
  brand: { select: { name: true, slug: true } },
  // productId: the family product (RD-POWERTRONIC-ECU, …) whose V3/V4 photos stand in for a listing without its own
  powertronicListing: { select: { id: true, productId: true, generationStatus: true } },
} satisfies Prisma.ProductInclude;

/** Structural shape toCard needs (satisfied by both list rows and the detail query). */
type CardSource = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  lowStockThreshold: number;
  isFeatured: boolean;
  isSample: boolean;
  images: { url: string; alt: string }[];
  variants: { id: string; title: string; sku: string | null; price: number; compareAtPrice: number | null; stock: number }[];
  category: { name: string; slug: string };
  brand: { name: string; slug: string } | null;
  powertronicListing: { id: string } | null;
};

type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

const isDefaultTitle = (t: string) => /^default title$/i.test(t.trim());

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

function toCard(p: CardSource, ratings: Map<string, { average: number; count: number }>): ProductCardDTO {
  const [first, second] = p.images;
  const vs = p.variants;
  const single = vs.length === 1 ? vs[0] : null;
  const priceFrom = vs.length ? Math.min(...vs.map((v) => v.price)) : p.price;
  const stock = vs.length ? vs.reduce((n, v) => n + Math.max(0, v.stock), 0) : p.stock;
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: single?.sku ?? p.sku,
    price: priceFrom,
    compareAtPrice: vs.length ? (single?.compareAtPrice ?? null) : p.compareAtPrice,
    stock,
    lowStockThreshold: p.lowStockThreshold,
    isFeatured: p.isFeatured,
    isSample: p.isSample,
    image: first ? { url: first.url, alt: first.alt } : null,
    hoverImage: second ? { url: second.url, alt: second.alt } : null,
    category: p.category,
    brand: p.brand,
    rating: ratings.get(p.id) ?? null,
    variantCount: vs.length,
    priceFrom,
    variantId: single?.id ?? null,
    variantTitle: single && !isDefaultTitle(single.title) ? single.title : null,
    toOrder: isSuppliedToOrder(p, stock),
  };
}

/**
 * Card photos for ECU listings without a photo of their own: the family product's photo of the listing's verified
 * generation (V3/V4), the same rule as the PowerTRONIC pages and the publish gate (selectListingGallery). Listings whose
 * generation is not verified, and every other product, keep the placeholder. One query for the whole page.
 */
async function familyCardImages(rows: CardRow[]): Promise<Map<string, ImageDTO>> {
  const wanted = rows.flatMap((r) => {
    const l = r.powertronicListing;
    const generation = l && r.images.length === 0 ? customerGeneration(l.generationStatus) : null;
    return l && generation ? [{ productId: r.id, familyId: l.productId, generation, name: r.name }] : [];
  });
  const out = new Map<string, ImageDTO>();
  if (wanted.length === 0) return out;
  const family = await db.productImage.findMany({
    where: { ...publicImageWhere, productId: { in: [...new Set(wanted.map((w) => w.familyId))] }, ecuGeneration: { in: [...new Set(wanted.map((w) => w.generation))] } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { url: true, alt: true, permission: true, ecuGeneration: true, productId: true },
  });
  for (const w of wanted) {
    const first = selectListingGallery({ own: [], family: family.filter((f) => f.productId === w.familyId), generation: w.generation, isAllowedUrl: isAllowedImageUrl }).images[0];
    if (first) out.set(w.productId, { url: first.url, alt: first.alt || w.name });
  }
  return out;
}

async function toCards(rows: CardRow[]): Promise<ProductCardDTO[]> {
  const [ratings, family] = await Promise.all([ratingsFor(rows.map((r) => r.id)), familyCardImages(rows)]);
  return rows.map((r) => {
    const card = toCard(r, ratings);
    return card.image ? card : { ...card, image: family.get(r.id) ?? null };
  });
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

/** Imported text must never reach the page as markup: drop tags, decode the common entities. */
function toPlain(input: string): string {
  if (!/[<&]/.test(input)) return input;
  return input
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readOptions(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" || typeof v === "number") {
      const value = String(v).trim();
      if (k.trim() && value) out[k.trim()] = value;
    }
  }
  return out;
}

type DetailVariantRow = {
  id: string;
  title: string;
  sku: string | null;
  options: unknown;
  price: number;
  compareAtPrice: number | null;
  stock: number;
};

/** Variants (already filtered to purchasable + ordered by position) → DTOs + option groups. */
function buildVariants(rows: DetailVariantRow[]): { variants: ProductVariantDTO[]; options: ProductOptionDTO[] } {
  const parsed = rows.map((r) => ({ row: r, options: readOptions(r.options) }));
  const anyOptions = parsed.some((p) => Object.keys(p.options).length > 0);
  const variants: ProductVariantDTO[] = parsed.map(({ row, options }) => ({
    id: row.id,
    title: row.title,
    sku: row.sku,
    // variants without option data fall back to a single synthetic "Option" group keyed by their title
    options: anyOptions || rows.length < 2 ? options : { Option: row.title },
    price: row.price,
    compareAtPrice: row.compareAtPrice && row.compareAtPrice > row.price ? row.compareAtPrice : null,
    inStock: row.stock > 0,
    maxQuantity: Math.max(0, row.stock),
  }));
  if (variants.length < 2) return { variants, options: [] };

  const groups = new Map<string, string[]>();
  for (const v of variants) {
    for (const [name, value] of Object.entries(v.options)) {
      const list = groups.get(name) ?? [];
      if (!list.includes(value)) list.push(value);
      groups.set(name, list);
    }
  }
  return { variants, options: [...groups.entries()].map(([name, values]) => ({ name, values })) };
}

// ───────────────────────────────────────────────────────────── categories & brands

/** Active MAIN categories in display order, each with its active subcategories in `children`. */
export const getCategories = cache(async (): Promise<CategoryDTO[]> => {
  const rows = await db.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: { where: publicProductWhere } } } },
  });
  const toDto = (c: (typeof rows)[number], parent: CategoryDTO["parent"], children: CategoryDTO[]): CategoryDTO => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    tagline: c.tagline,
    description: c.description,
    imageUrl: c.imageUrl,
    productCount: c._count.products + children.reduce((n, s) => n + s.productCount, 0),
    parent,
    children,
  });
  return categoryTree(rows).map(({ row, children }) =>
    toDto(row, null, children.map((c) => toDto(c, { name: row.name, slug: row.slug }, []))),
  );
});

/** A main category or a subcategory. Null when it, or its main category, is hidden. */
export const getCategoryBySlug = cache(async (slug: string): Promise<CategoryDTO | null> => {
  const all = await getCategories();
  return all.flatMap((c) => [c, ...c.children]).find((c) => c.slug === slug) ?? null;
});

export const getBrands = cache(async (): Promise<BrandDTO[]> => {
  const rows = await db.brand.findMany({
    where: { isActive: true },
    orderBy: [{ isSample: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: { where: publicProductWhere } } } },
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
 * Compatibility predicate: the product lists this ACTIVE motorcycle AND (when a year is given)
 * its fitment covers that year (see fitsYearWhere). The caller has already validated the year
 * against the motorcycle's own range.
 */
export function fitmentWhere(motorcycleSlug: string, year?: number): Prisma.CompatibilityWhereInput {
  const where: Prisma.CompatibilityWhereInput = {
    motorcycle: { slug: motorcycleSlug, isActive: true, brand: { isActive: true } },
  };
  if (year != null) where.AND = [fitsYearWhere(year)];
  return where;
}

const bikeModelInclude = {
  _count: { select: { compatibility: { where: { product: publicProductWhere } } } },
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

const bikeProductsWhere = (motorcycleSlug: string, year: number): Prisma.ProductWhereInput => ({
  ...publicProductWhere,
  compatibility: { some: fitmentWhere(motorcycleSlug, year) },
});

/** Number of public products that fit a bike + year. */
export const countProductsForBike = cache(
  async (motorcycleSlug: string, year: number): Promise<number> => db.product.count({ where: bikeProductsWhere(motorcycleSlug, year) }),
);

/**
 * Main-category facets for a bike + year (only those that have fitting PUBLIC products). Products of a subcategory
 * count towards its main category, once, exactly as selecting that facet in getProducts finds them.
 */
export async function getBikeCategoryFacets(
  motorcycleSlug: string,
  year: number,
): Promise<{ slug: string; name: string; count: number }[]> {
  const facet = { slug: true, name: true, sortOrder: true } as const;
  const rows = await db.product.findMany({
    where: { ...bikeProductsWhere(motorcycleSlug, year), category: publicCategoryWhere },
    select: { category: { select: { ...facet, parent: { select: facet } } } },
  });
  const map = new Map<string, { slug: string; name: string; count: number; sortOrder: number }>();
  for (const { category } of rows) {
    const c = category.parent ?? category;
    const e = map.get(c.slug) ?? { slug: c.slug, name: c.name, count: 0, sortOrder: c.sortOrder };
    e.count += 1;
    map.set(c.slug, e);
  }
  return [...map.values()].sort((a, b) => a.sortOrder - b.sortOrder).map(({ slug, name, count }) => ({ slug, name, count }));
}

// ───────────────────────────────────────────────────────────── products

/** Number of public products (cached per request). Drives empty states and the hero stat. */
export const getPublicProductCount = cache(async (): Promise<number> => db.product.count({ where: publicProductWhere }));

type PriceRow = { id: string; price: number; variants: { price: number }[] };
const effectivePrice = (r: PriceRow) => (r.variants.length ? Math.min(...r.variants.map((v) => v.price)) : r.price);

const priceSelect = {
  id: true,
  price: true,
  variants: { where: purchasableVariantWhere, select: { price: true } },
} satisfies Prisma.ProductSelect;

export async function getProducts(filters: ProductFilters = {}): Promise<ProductListResult> {
  const perPage = Math.min(Math.max(Math.trunc(filters.perPage ?? 12) || 12, 1), 48);
  // a huge or odd page number from the address bar shows an empty page instead of failing
  const page = Math.min(Math.max(Math.trunc(filters.page ?? 1) || 1, 1), 1000);

  const and: Prisma.ProductWhereInput[] = [];

  if (filters.q?.trim()) {
    const q = filters.q.trim().slice(0, 100);
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { shortDescription: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { tags: { has: q.toLowerCase() } },
        { brand: { name: { contains: q, mode: "insensitive" } } },
        { category: { OR: [{ name: { contains: q, mode: "insensitive" } }, { parent: { name: { contains: q, mode: "insensitive" } } }] } },
        { variants: { some: { ...purchasableVariantWhere, sku: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }
  if (filters.category?.length) and.push({ category: categoryScope(filters.category) });
  if (filters.brand?.length) and.push({ brand: { slug: { in: filters.brand } } });

  // availability: variant products are judged by their purchasable variants, others by product stock. ECU and FuelX
  // listings can always be ordered (from stock, or supplied to order: lib/supply), so they count as available.
  const inStock: Prisma.ProductWhereInput = {
    OR: [
      { variants: { none: purchasableVariantWhere }, stock: { gt: 0 } },
      { variants: { some: { ...purchasableVariantWhere, stock: { gt: 0 } } } },
      { powertronicListing: { isNot: null } },
    ],
  };
  if (filters.availability === "in-stock") and.push(inStock);
  if (filters.availability === "out-of-stock") and.push({ NOT: inStock });
  if (filters.bike) {
    const year = filters.year != null && Number.isInteger(filters.year) && filters.year >= 1900 && filters.year <= 2100 ? filters.year : undefined;
    and.push({ compatibility: { some: fitmentWhere(filters.bike, year) } });
  }

  const where: Prisma.ProductWhereInput = { ...publicProductWhere, ...(and.length ? { AND: and } : {}) };

  const priced = filters.minPrice != null || filters.maxPrice != null || filters.sort === "price-asc" || filters.sort === "price-desc";

  // every order ends on the id: without a unique last key, rows with equal values (most products have salesCount 0) come
  // back in any order, so page 2 could repeat page 1's products and skip others
  const dbOrder: Prisma.ProductOrderByWithRelationInput[] = [
    ...((): Prisma.ProductOrderByWithRelationInput[] => {
      switch (filters.sort) {
        case "newest":
          return [{ createdAt: "desc" }];
        case "popular":
          return [{ salesCount: "desc" }];
        case "name":
          return [{ name: "asc" }];
        default:
          return [{ isFeatured: "desc" }, { salesCount: "desc" }];
      }
    })(),
    { id: "asc" },
  ];

  let total: number;
  let rows: CardRow[];

  if (priced) {
    // The effective price (lowest purchasable variant, else product price) can't be expressed in a
    // single Prisma filter, so price filtering/sorting resolves ids in memory, then loads the page.
    const candidates = await db.product.findMany({ where, select: priceSelect });
    let list = candidates.map((r) => ({ id: r.id, price: effectivePrice(r) }));
    if (filters.minPrice != null) list = list.filter((r) => r.price >= filters.minPrice!);
    if (filters.maxPrice != null) list = list.filter((r) => r.price <= filters.maxPrice!);
    if (filters.sort === "price-asc") list.sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
    else if (filters.sort === "price-desc") list.sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
    total = list.length;
    const ids = list.slice((page - 1) * perPage, page * perPage).map((r) => r.id);
    const found = ids.length ? await db.product.findMany({ where: { id: { in: ids } }, include: cardInclude }) : [];
    const byId = new Map(found.map((r) => [r.id, r]));
    rows = ids.map((id) => byId.get(id)).filter((r): r is CardRow => !!r);
  } else {
    [total, rows] = await Promise.all([
      db.product.count({ where }),
      db.product.findMany({ where, orderBy: dbOrder, include: cardInclude, skip: (page - 1) * perPage, take: perPage }),
    ]);
  }

  const boundRows = await db.product.findMany({ where: publicProductWhere, select: priceSelect });
  const prices = boundRows.map(effectivePrice);

  return {
    items: await toCards(rows),
    total,
    page,
    perPage,
    pageCount: Math.max(1, Math.ceil(total / perPage)),
    priceBounds: { min: prices.length ? Math.min(...prices) : 0, max: prices.length ? Math.max(...prices) : 0 },
  };
}

export async function getFeaturedProducts(limit = 8): Promise<ProductCardDTO[]> {
  const rows = await db.product.findMany({
    where: { ...publicProductWhere, isFeatured: true },
    orderBy: [{ salesCount: "desc" }, { id: "asc" }],
    include: cardInclude,
    take: limit,
  });
  return toCards(rows);
}

export async function getBestSellers(limit = 8): Promise<ProductCardDTO[]> {
  const rows = await db.product.findMany({
    where: publicProductWhere,
    orderBy: [{ salesCount: "desc" }, { id: "asc" }],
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
    where: { ...publicProductWhere, slug },
    include: {
      powertronicListing: { select: { id: true } },
      images: { where: publicImageWhere, orderBy: { sortOrder: "asc" }, select: { url: true, alt: true } },
      variants: {
        where: purchasableVariantWhere,
        orderBy: [{ position: "asc" }, { price: "asc" }],
        select: { id: true, title: true, sku: true, options: true, price: true, compareAtPrice: true, stock: true },
      },
      category: { select: { name: true, slug: true, parent: { select: { name: true, slug: true } } } },
      brand: { select: { name: true, slug: true } },
      compatibility: {
        include: {
          motorcycle: { include: { brand: { select: { name: true, slug: true, sortOrder: true, isActive: true } } } },
        },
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
  const { variants, options } = buildVariants(p.variants);
  const fitment: FitmentDTO[] = p.compatibility
    .filter((c) => c.motorcycle.isActive && c.motorcycle.brand.isActive)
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
      years: c.years ?? [],
      yearsSpecified: c.yearFrom != null || c.yearTo != null || (c.years?.length ?? 0) > 0,
      notes: c.notes ? toPlain(c.notes) : null,
      verified: c.verified === true,
      source: c.source,
    }));
  const specs = Array.isArray(p.specs)
    ? (p.specs as unknown[])
        .filter(
          (s): s is { label: unknown; value: unknown } =>
            typeof s === "object" && s !== null && "label" in s && "value" in s,
        )
        .map((s) => ({ label: toPlain(String(s.label ?? "")).trim(), value: toPlain(String(s.value ?? "")).trim() }))
        .filter((s) => s.label && s.value)
    : [];

  return {
    ...card,
    category: { name: p.category.name, slug: p.category.slug, parent: p.category.parent ?? null },
    variants,
    options,
    shortDescription: toPlain(p.shortDescription),
    description: toPlain(p.description),
    specs,
    features: p.features.map(toPlain).filter(Boolean),
    tags: p.tags,
    images: p.images.map((i): ImageDTO => ({ url: i.url, alt: i.alt })),
    compatibility: fitment.map((f) => ({
      make: f.brandName,
      model: f.model,
      yearFrom: f.yearFrom,
      yearTo: f.yearTo,
      notes: f.notes,
      verified: f.verified,
      source: f.source,
    })),
    fitment,
    reviews: p.reviews.map(toReview),
  };
});

/** Same category first, then the rest of its main category, then anything else. */
export async function getRelatedProducts(
  product: { id: string; category: { slug: string; parent?: { slug: string } | null } },
  limit = 4,
): Promise<ProductCardDTO[]> {
  const { slug, parent } = product.category;
  const tiers: { where: Prisma.ProductWhereInput; orderBy: Prisma.ProductOrderByWithRelationInput }[] = [
    { where: { category: { slug } }, orderBy: { salesCount: "desc" } },
    { where: { category: categoryScope([parent?.slug ?? slug]) }, orderBy: { salesCount: "desc" } },
    { where: {}, orderBy: { isFeatured: "desc" } },
  ];
  const rows: CardRow[] = [];
  for (const { where, orderBy } of tiers) {
    if (rows.length >= limit) break;
    const more = await db.product.findMany({
      where: { ...publicProductWhere, ...where, id: { notIn: [product.id, ...rows.map((r) => r.id)] } },
      orderBy,
      include: cardInclude,
      take: limit - rows.length,
    });
    rows.push(...more);
  }
  return toCards(rows);
}

export async function getProductSlugs(): Promise<string[]> {
  const rows = await db.product.findMany({ where: publicProductWhere, select: { slug: true } });
  return rows.map((r) => r.slug);
}

/** Public products for the sitemap. */
export async function getSitemapProducts(): Promise<{ slug: string; updatedAt: Date }[]> {
  return db.product.findMany({ where: publicProductWhere, select: { slug: true, updatedAt: true } });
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

/** Approved reviews only; product reviews also require the product itself to be public. */
export async function getReviews(opts: { limit?: number; storeOnly?: boolean } = {}): Promise<ReviewDTO[]> {
  const rows = await db.review.findMany({
    where: {
      isApproved: true,
      ...(opts.storeOnly ? { productId: null } : { OR: [{ productId: null }, { product: publicProductWhere }] }),
    },
    orderBy: [{ rating: "desc" }, { createdAt: "desc" }],
    include: { product: { select: { name: true, slug: true } } },
    take: opts.limit,
  });
  return rows.map(toReview);
}

/** Gallery: published-build images plus admin "gallery" media, de-duplicated. */
export async function getGalleryImages(limit = 9): Promise<ImageDTO[]> {
  const [mods, media] = await Promise.all([
    db.modificationImage.findMany({
      where: { modification: { isPublished: true } },
      orderBy: { createdAt: "desc" },
      take: limit * 2,
    }),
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
