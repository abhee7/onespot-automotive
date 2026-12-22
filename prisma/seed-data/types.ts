// Shapes of the STRUCTURAL reference data consumed by prisma/seed.ts (categories and motorcycles).
// Demo catalogue/customer/order types were removed together with the demo data.

export type SeedCategory = {
  name: string;
  slug: string;
  tagline: string; // <= 60 chars
  description: string; // 1–2 sentences
  imageUrl: string; // category banner photography (UI imagery, not product photos)
  sortOrder: number; // position among its siblings
  parentSlug?: string; // main category this one belongs to (two levels at most); omit for a main category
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
  yearFrom: number; // first model year sold in India for this generation (approximate)
  yearTo: number | null; // null = still on sale
  segment: string; // Cafe Racer | Roadster | Adventure | Naked | Sport | Cruiser | Scrambler | Commuter | Tourer
  engineCc: number;
  imageUrl: string; // representative photo (not the exact model)
};
