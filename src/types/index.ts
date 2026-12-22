// Storefront data-transfer types. These are plain serialisable objects (safe to
// pass from Server Components to Client Components). Produced by src/services/catalog.ts.

export type ImageDTO = { url: string; alt: string };

export type CategoryRef = { name: string; slug: string };

export type CategoryDTO = {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  imageUrl: string | null;
  /** public products in this category and its active subcategories, each counted once */
  productCount: number;
  /** null for a main category */
  parent: CategoryRef | null;
  /** active subcategories in display order; always empty on a subcategory (two levels at most) */
  children: CategoryDTO[];
};

export type BrandDTO = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  website: string | null;
  country: string | null;
  sortOrder: number;
  isSample: boolean;
  productCount: number;
};

/** Compact product used by cards, grids and the cart. */
export type ProductCardDTO = {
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
  image: ImageDTO | null;
  hoverImage: ImageDTO | null;
  category: { name: string; slug: string };
  brand: { name: string; slug: string } | null;
  rating: { average: number; count: number } | null;
  /** Number of purchasable (active, priced) variants. 0 = sold at product level. */
  variantCount: number;
  /** Lowest purchasable price: the lowest variant price, or the product price. */
  priceFrom: number;
  /** Set only when the product has exactly one variant (so a quick add can carry it). */
  variantId: string | null;
  variantTitle: string | null;
  /** Motorcycle-specific ECU / FuelX listing without stock: it can still be ordered (lib/supply). */
  toOrder?: boolean;
};

export type FitmentSourceDTO = "MANUAL" | "IMPORTED";

export type CompatibilityDTO = {
  make: string;
  model: string;
  yearFrom: number | null;
  yearTo: number | null;
  notes: string | null;
  verified: boolean;
  source: FitmentSourceDTO;
};

export type ReviewDTO = {
  id: string;
  authorName: string;
  authorCity: string | null;
  rating: number;
  title: string | null;
  body: string;
  isSample: boolean;
  createdAt: string; // ISO
  product: { name: string; slug: string } | null;
};

/** Purchasable variant (active, price > 0) shown on the product page. */
export type ProductVariantDTO = {
  id: string;
  title: string;
  sku: string | null;
  options: Record<string, string>;
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
  /** Units available for this variant (the client caps a single line at 10). */
  maxQuantity: number;
};

export type ProductOptionDTO = { name: string; values: string[] };

export type ProductDetailDTO = ProductCardDTO & {
  category: CategoryRef & { parent: CategoryRef | null };
  variants: ProductVariantDTO[];
  options: ProductOptionDTO[];
  shortDescription: string;
  description: string;
  specs: { label: string; value: string }[];
  features: string[];
  tags: string[];
  images: ImageDTO[];
  compatibility: CompatibilityDTO[];
  /** Same records as `compatibility`, with brand/model slugs for linking + fitment checks. */
  fitment: FitmentDTO[];
  reviews: ReviewDTO[];
};

export type ModificationDTO = {
  id: string;
  title: string;
  slug: string;
  bikeMake: string;
  bikeModel: string;
  buildType: string;
  summary: string;
  description: string;
  coverImage: string;
  images: ImageDTO[];
  partsUsed: string[];
  durationDays: number | null;
  isFeatured: boolean;
  isSample: boolean;
};

// ── Shop by Bike ────────────────────────────────────────────────────────

/** Motorcycle manufacturer with its models — powers the bike selector. */
export type BikeBrandDTO = {
  id: string;
  name: string;
  slug: string;
  country: string | null;
  models: BikeModelDTO[];
};

export type BikeModelDTO = {
  id: string;
  slug: string; // global Motorcycle.slug
  modelSlug: string; // URL segment
  model: string;
  segment: string | null;
  engineCc: number | null;
  imageUrl: string | null;
  yearFrom: number;
  yearTo: number | null;
  years: number[]; // expanded yearFrom..(yearTo ?? current year), newest first
  /** number of active products listing this model (any year) */
  productCount: number;
};

/** A fully-resolved bike for the /shop-by-bike/[brand]/[model]/[year] page. */
export type BikeSelectionDTO = {
  brand: { name: string; slug: string; country: string | null };
  model: BikeModelDTO;
  year: number;
};

/** Fitment entry shown on product pages ("Compatible with"). */
export type FitmentDTO = {
  motorcycleSlug: string;
  brandName: string;
  brandSlug: string;
  model: string;
  modelSlug: string;
  yearFrom: number;
  yearTo: number | null; // null = current
  /** exact model years when the range has gaps; empty = every year of the range */
  years: number[];
  /** false when the fitment row names no years at all: yearFrom/yearTo are then the motorcycle's own production range */
  yearsSpecified: boolean;
  notes: string | null;
  verified: boolean;
  source: FitmentSourceDTO;
};

export type MotorcycleOption ={ make: string; models: { slug: string; model: string; yearFrom: number; yearTo: number | null }[] };

export type ProductSort = "featured" | "newest" | "price-asc" | "price-desc" | "popular" | "name";

export type ProductFilters = {
  q?: string;
  category?: string[]; // category slugs
  brand?: string[]; // brand slugs
  minPrice?: number;
  maxPrice?: number;
  availability?: "in-stock" | "out-of-stock";
  bike?: string; // motorcycle slug
  year?: number; // with `bike`: only products whose fitment covers this model year
  sort?: ProductSort;
  page?: number;
  perPage?: number;
};

export type ProductListResult = {
  items: ProductCardDTO[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
  priceBounds: { min: number; max: number };
};

export type StoreSettings = {
  businessName: string;
  tagline: string;
  description: string;
  logoUrl: string | null;
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  addressLine: string | null;
  city: string;
  state: string;
  businessHours: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  youtubeUrl: string | null;
  announcement: string;
  announcementEnabled: boolean;
  shippingFlatFee: number;
  freeShippingThreshold: number;
  demoMode: boolean;
};

/** Cart line as persisted on the client (prices are re-validated on the server at checkout). */
export type CartLine = {
  productId: string;
  /** Selected variant (null/absent for products sold at product level). */
  variantId?: string | null;
  variantTitle?: string | null;
  slug: string;
  name: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  image: string | null;
  quantity: number;
  maxQuantity: number;
  /** Supplied to order, not from stock. */
  toOrder?: boolean;
};

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };
