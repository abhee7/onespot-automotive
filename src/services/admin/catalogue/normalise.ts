// Pure normalisation helpers: price parsing, vendor/category mapping, text cleaning, status evaluation.
import { mapCategory } from "./category-map";
import { buildFitment, slugify, type FitmentResult } from "./fitment";
import type { SourceRecord } from "./types";

export const RRP_BRAND_SLUG = "red-rooster-performance";

/** "16900.00" -> 16900. Whole INR. Returns null for missing/invalid/negative values. */
export function parsePriceInr(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "string" && !/\d/.test(v)) return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

/** All four Red Rooster vendor spellings -> the brand slug. Other vendors -> null. */
export function mapVendorToBrandSlug(vendor: string | null | undefined): string | null {
  const v = (vendor ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return v.includes("redrooster") ? RRP_BRAND_SLUG : null;
}

export function cleanText(s: string | null | undefined): string {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—", hellip: "…" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g: string) => {
    if (g[0] === "#") {
      const code = g[1].toLowerCase() === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[g.toLowerCase()] ?? m;
  });
}

/** Source HTML -> plain paragraphs (blank line between blocks, line breaks kept). */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return "";
  const withBreaks = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|h[1-6]|ul|ol|table|blockquote)\s*>/gi, "\n\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<\/\s*li\s*>/gi, "\n")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(withBreaks)
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** First sentence of the text, hard-capped at `max` characters. */
export function firstSentence(text: string, max = 160): string {
  const flat = cleanText(text);
  if (!flat) return "";
  const m = /^(.+?[.!?])(\s|$)/.exec(flat);
  const s = m ? m[1] : flat;
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > 40 ? cut.slice(0, sp) : cut).trimEnd() + "…";
}

export function specsToArray(specs: Record<string, unknown> | null | undefined): { label: string; value: string }[] {
  if (!specs || typeof specs !== "object") return [];
  return Object.entries(specs)
    .map(([label, value]) => ({ label: cleanText(label), value: cleanText(String(value ?? "")) }))
    .filter((s) => s.label && s.value);
}

/** Strip Shopify CDN size suffixes/params so we fetch the original upload. */
export function stripShopifyImageSize(url: string): string {
  try {
    const u = new URL(url);
    for (const k of ["width", "height", "crop", "w", "h"]) u.searchParams.delete(k);
    u.pathname = u.pathname.replace(/_(?:\d+x\d*|x\d+)(?:_crop_\w+)?(\.[a-z0-9]+)$/i, "$1");
    return u.toString();
  } catch {
    return url;
  }
}

/** Unique slug: base, base-2, base-3 ... given the set of slugs already taken. */
export function uniqueSlug(base: string, taken: Set<string>): string {
  const b = slugify(base) || "product";
  if (!taken.has(b)) return b;
  let i = 2;
  while (taken.has(`${b}-${i}`)) i++;
  return `${b}-${i}`;
}

/** Title normalised for duplicate comparison: lowercase, no punctuation, no finish words. */
const FINISH_WORDS = ["black", "matte", "matt", "polish", "polished", "finish", "chrome", "silver", "red", "blue", "gold", "ceramic", "coated", "satin", "gloss", "glossy", "carbon", "brushed"];
export function normaliseTitle(title: string): string {
  const words = title
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !FINISH_WORDS.includes(w));
  return words.join(" ");
}

// ── Review flags ──────────────────────────────────────────────────────────────────────────────────
/** Source flags that put a row in NEEDS_REVIEW before validation is attempted. */
export const REVIEW_TRIGGER_FLAGS = ["missing_description", "price_missing", "no_images", "description_has_claims"] as const;
/** Flags derived by the pipeline itself (recomputed on every sync). */
export const DERIVED_FLAGS = ["category_guess", "fitment_unclear", "possible_duplicate"] as const;
/** Flags that make an imported Product NEEDS_REVIEW rather than DRAFT. Others are informational. */
export const PRODUCT_REVIEW_FLAGS = new Set<string>([
  "missing_description",
  "price_missing",
  "no_images",
  "description_has_claims",
  "no_compatibility",
  "category_guess",
  "fitment_unclear",
  "possible_duplicate",
  "generated_sku",
  "variant_sku_collision",
  "description_not_authorized",
]);

export type EvaluateOptions = { imagesAuthorized: boolean; descriptionsAuthorized: boolean };

export type MappedProduct = {
  name: string;
  handle: string;
  sku: string | null;
  categorySlug: string;
  categoryGuessed: boolean;
  brandSlug: string | null;
  description: string;
  shortDescription: string;
  specs: { label: string; value: string }[];
  tags: string[];
  sourceDescriptionHtml: string | null;
  sourcePrice: number | null;
  sourceCompareAtPrice: number | null;
  variants: {
    title: string;
    sku: string | null;
    options: Record<string, string>;
    position: number;
    sourceVariantId: string;
    sourcePrice: number | null;
    sourceCompareAtPrice: number | null;
    sourceAvailable: boolean | null;
    weightGrams: number | null;
  }[];
  images: { sourceUrl: string; url: string; width: number | null; height: number | null; alt: string; sortOrder: number }[];
  fitment: FitmentResult;
  flags: string[];
};

function optionNames(rec: SourceRecord): string[] {
  return (rec.options ?? []).map((o) => o.name);
}

/** Pure mapping of a source record to what the Onespot product would look like. */
export function mapSourceToProduct(rec: SourceRecord, opts: EvaluateOptions): MappedProduct {
  const flags = new Set<string>(rec.reviewFlags ?? []);
  const cat = mapCategory({ title: rec.title, productType: rec.productType, tags: rec.tags ?? [], collections: rec.collections ?? [] });
  if (cat.guessed) flags.add("category_guess");

  const fitment = buildFitment(rec);
  if (fitment.unclear.length) flags.add("fitment_unclear");

  const title = cleanText(rec.title);
  const text = htmlToText(rec.sourceDescriptionHtml);
  let description = "";
  if (opts.descriptionsAuthorized) description = text;
  else if (text) flags.add("description_not_authorized");
  const shortDescription = opts.descriptionsAuthorized ? firstSentence(text, 160) : "";

  const names = optionNames(rec);
  const variants = (rec.variants ?? []).map((v, i) => {
    const raw = [v.option1, v.option2, v.option3];
    const options: Record<string, string> = {};
    raw.forEach((val, idx) => {
      if (val && names[idx]) options[names[idx]] = val;
    });
    return {
      title: cleanText(v.title) || title,
      sku: cleanText(v.sku) || null,
      options,
      position: i,
      sourceVariantId: String(v.sourceVariantId),
      sourcePrice: parsePriceInr(v.price),
      sourceCompareAtPrice: parsePriceInr(v.compareAtPrice),
      sourceAvailable: v.sourceAvailable ?? null,
      weightGrams: typeof v.weightGrams === "number" && v.weightGrams > 0 ? Math.round(v.weightGrams) : null,
    };
  });
  const prices = variants.map((v) => v.sourcePrice).filter((p): p is number => p !== null && p > 0);
  const compare = variants.map((v) => v.sourceCompareAtPrice).filter((p): p is number => p !== null && p > 0);

  const images = [...(rec.images ?? [])]
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((im, i) => ({
      sourceUrl: im.url,
      url: im.url,
      width: im.width ?? null,
      height: im.height ?? null,
      alt: title,
      sortOrder: i,
    }));

  return {
    name: title,
    handle: rec.handle,
    sku: variants.find((v) => v.sku)?.sku ?? null,
    categorySlug: cat.slug,
    categoryGuessed: cat.guessed,
    brandSlug: mapVendorToBrandSlug(rec.vendor),
    description,
    shortDescription,
    specs: specsToArray(rec.specs),
    tags: [...new Set((rec.tags ?? []).map(cleanText).filter(Boolean))],
    sourceDescriptionHtml: rec.sourceDescriptionHtml ?? null,
    sourcePrice: prices.length ? Math.min(...prices) : null,
    sourceCompareAtPrice: compare.length ? Math.min(...compare) : null,
    variants,
    images,
    fitment,
    flags: [...flags],
  };
}

export type Evaluation = {
  status: "EXTRACTED" | "NEEDS_REVIEW" | "IMAGE_PERMISSION_PENDING" | "READY_TO_IMPORT";
  flags: string[];
  valid: boolean;
  problems: string[];
  mapped: MappedProduct;
  priceMin: number | null;
  priceMax: number | null;
};

/** Staging status for a not-yet-imported row (before duplicate detection). */
export function evaluateStaged(rec: SourceRecord, opts: EvaluateOptions): Evaluation {
  const mapped = mapSourceToProduct(rec, opts);
  const flags = mapped.flags;
  const prices = mapped.variants.map((v) => v.sourcePrice).filter((p): p is number => p !== null && p > 0);
  const problems: string[] = [];
  if (!mapped.name) problems.push("missing title");
  if (prices.length === 0) problems.push("no variant with a price");
  if (mapped.images.length === 0) problems.push("no images");
  if (!mapped.categorySlug) problems.push("no category");

  const triggered = flags.some((f) => (REVIEW_TRIGGER_FLAGS as readonly string[]).includes(f));
  let status: Evaluation["status"] = triggered ? "NEEDS_REVIEW" : "EXTRACTED";
  const valid = problems.length === 0;
  if (valid) status = mapped.images.length > 0 && !opts.imagesAuthorized ? "IMAGE_PERMISSION_PENDING" : "READY_TO_IMPORT";

  return {
    status,
    flags,
    valid,
    problems,
    mapped,
    priceMin: prices.length ? Math.min(...prices) : null,
    priceMax: prices.length ? Math.max(...prices) : null,
  };
}
