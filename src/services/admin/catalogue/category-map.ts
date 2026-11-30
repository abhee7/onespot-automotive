// Category mapping table for imported products. EDIT HERE to change how source products map to the
// 10 Onespot categories (slugs live in prisma/seed-data/categories.ts). Rules run in order; the first
// rule whose pattern matches any of the haystack parts wins. No match => performance-accessories + "category_guess".

export type CategoryRule = {
  slug: string;
  /** Tested against productType, tags, collection handles/titles and the product title. */
  patterns: RegExp[];
};

export const DEFAULT_CATEGORY_SLUG = "performance-accessories";

export const CATEGORY_RULES: CategoryRule[] = [
  { slug: "helmets", patterns: [/\bhelmets?\b/i] },
  { slug: "riding-gear", patterns: [/\bt-?shirts?\b/i, /\bapparel\b/i, /\bjackets?\b/i, /\bgloves?\b/i] },
  {
    slug: "exhaust-systems",
    patterns: [/\bexhausts?\b/i, /\bheader[\s-]?pipes?\b/i, /\bbend pipe\b/i, /\bsilencers?\b/i, /\bmufflers?\b/i, /\ball-exhaust\b/i],
  },
  { slug: "crash-guards-protection", patterns: [/crash guards?/i, /frame sliders?/i, /\bprotection\b/i, /\bbash plates?\b/i, /\bsliders?\b/i] },
  { slug: "lighting", patterns: [/\blights?\b/i, /\bindicators?\b/i, /\bheadlamps?\b/i, /\bheadlights?\b/i] },
  { slug: "bike-styling", patterns: [/\bmirrors?\b/i, /tank pads?/i, /\bstyling\b/i] },
  { slug: "luggage-storage", patterns: [/\bracks?\b/i, /saddle stays?/i, /\bluggage\b/i, /\bsaddle ?bags?\b/i, /\bpanniers?\b/i] },
];

export type CategoryInput = {
  title: string;
  productType: string | null;
  tags: string[];
  collections: { handle: string; title: string }[];
};

export function mapCategory(input: CategoryInput): { slug: string; guessed: boolean } {
  const parts = [
    input.productType ?? "",
    input.title,
    ...input.tags,
    ...input.collections.flatMap((c) => [c.handle, c.title]),
  ];
  for (const rule of CATEGORY_RULES) {
    if (rule.patterns.some((p) => parts.some((part) => p.test(part)))) return { slug: rule.slug, guessed: false };
  }
  return { slug: DEFAULT_CATEGORY_SLUG, guessed: true };
}
