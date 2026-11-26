// Shapes consumed by prisma/seed.ts. All content is DEMONSTRATION data.
// References between datasets use slugs (resolved to ids by the seed script).

export type SeedCategory = {
  name: string;
  slug: string;
  tagline: string; // <= 60 chars
  description: string; // 1–2 sentences
  imageUrl: string; // from docs/image-pool.md
  sortOrder: number;
};

export type SeedBrand = {
  name: string; // FICTIONAL sample brand name (not a real company)
  slug: string;
  description: string;
  country: string;
};

/** Motorcycle manufacturer (real company — used only to describe fitment, never as a partner). */
export type SeedMotorcycleBrand = {
  name: string; // e.g. "Royal Enfield", "BMW Motorrad"
  slug: string; // URL segment, e.g. "royal-enfield", "bmw-motorrad"
  country: string;
  sortOrder: number;
};

export type SeedMotorcycle = {
  brandSlug: string; // must exist in motorcycleBrands
  model: string; // e.g. "Continental GT 650"
  slug: string; // GLOBAL unique slug "<brandSlug>-<modelSlug>", e.g. "royal-enfield-continental-gt-650"
  modelSlug: string; // URL segment unique within brand, e.g. "continental-gt-650"
  yearFrom: number; // first model year sold in India for this generation (approximate, sample)
  yearTo: number | null; // null = still on sale
  segment: string; // Cafe Racer | Roadster | Adventure | Naked | Sport | Cruiser | Scrambler | Commuter | Tourer
  engineCc: number;
  imageUrl: string; // representative photo from docs/image-pool.md (not the exact model)
};

export type SeedProduct = {
  name: string;
  slug: string;
  sku: string; // OSA-<CAT>-<NNN>
  categorySlug: string;
  brandSlug: string;
  shortDescription: string; // <= 140 chars
  description: string; // 2–3 short paragraphs separated by \n\n
  price: number; // INR, whole rupees, realistic Indian market price
  compareAtPrice: number | null; // > price when discounted
  stock: number; // 0..60; include a few low (1–4) and one or two at 0
  lowStockThreshold: number;
  specs: { label: string; value: string }[]; // 4–7 rows
  features: string[]; // 3–5 bullet points
  tags: string[];
  isFeatured: boolean;
  salesCount: number; // demo popularity
  images: { url: string; alt: string }[]; // 2–4 urls from docs/image-pool.md
  // Sample fitment — always shown as "unverified sample data"
  compatibility: { motorcycleSlug: string; yearFrom?: number; yearTo?: number; notes?: string }[];
};

export type SeedModification = {
  title: string;
  slug: string;
  bikeMake: string;
  bikeModel: string;
  buildType: string;
  summary: string; // 1 sentence
  description: string; // 2 paragraphs separated by \n\n
  coverImage: string;
  images: { url: string; alt: string }[]; // 3–5
  partsUsed: string[];
  durationDays: number;
  isFeatured: boolean;
  sortOrder: number;
};

export type SeedReview = {
  authorName: string; // first name + last initial, e.g. "Rohan K."
  authorCity: string; // Pune, Mumbai, Nashik, Bengaluru…
  rating: number; // 3–5
  title: string;
  body: string;
  productSlug: string | null; // null = store-level review
};

export type SeedCustomer = {
  name: string;
  email: string; // must end with @example.com
  phone: string; // obviously fake: +91 90000 0XXXX
  address: { line1: string; line2?: string; city: string; state: string; postalCode: string };
};

export type SeedOrder = {
  customerEmail: string;
  status: "PENDING" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
  daysAgo: number; // 0..90, used to spread createdAt for the sales chart
  items: { productSlug: string; quantity: number }[];
  notes?: string;
};

export type SeedEnquiry = {
  type: "PRODUCT" | "CONTACT" | "MODIFICATION" | "WHATSAPP";
  status: "NEW" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  name: string;
  email?: string;
  phone?: string;
  subject?: string;
  message: string;
  bikeModel?: string;
  productSlug?: string;
  daysAgo: number;
};
