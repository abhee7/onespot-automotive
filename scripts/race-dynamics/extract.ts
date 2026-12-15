/**
 * Official PowerTRONIC / FuelX catalogue extractor (review data only). Same contract as scripts/red-rooster/extract.ts.
 * Run: npx tsx scripts/race-dynamics/extract.ts
 *
 * - Reads only the public WooCommerce store catalogue of powertronicecu.com (allowed by its robots.txt).
 * - Sequential requests, >= 1.25 s apart, honest User-Agent, hard request cap. Stops on 429/403/captcha.
 * - Never downloads images. Nothing here is published; the output is source data for admin review.
 * - Prices are read in INR (the store's own currency option) and USD. They are the manufacturer's published
 *   prices: never Onespot prices, and never a replacement for the MRP printed in the owner's 2026 PDF.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseOfficialTitle } from "../../src/lib/ecu/parse-title";

const BASE = "https://powertronicecu.com";
const UA = "OnespotCatalogueAudit/1.0 (+catalogue review for a motorcycle accessories retailer)";
const DELAY_MS = 1250;
const MAX_REQUESTS = 40;
const PER_PAGE = 100;

let requestCount = 0;
let lastRequestAt = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(path: string): Promise<{ data: T; total: number; pages: number }> {
  if (requestCount >= MAX_REQUESTS) throw new Error("Request budget exhausted");
  const wait = lastRequestAt + DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
  requestCount++;
  const res = await fetch(BASE + path, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(90_000) });
  const body = await res.text();
  if (!res.ok || /captcha|are you a robot/i.test(body.slice(0, 2000))) throw new Error(`Stopped on ${path}: HTTP ${res.status}`);
  return { data: JSON.parse(body) as T, total: Number(res.headers.get("x-wp-total") ?? 0), pages: Number(res.headers.get("x-wp-totalpages") ?? 1) };
}

type Term = { id: number; name: string; slug: string };
type Prices = { price: string; regular_price: string; currency_code: string; currency_minor_unit: number };
type WooProduct = {
  id: number;
  name: string;
  slug: string;
  type: string;
  permalink: string;
  sku: string;
  short_description: string;
  description: string;
  prices: Prices;
  images: { id: number; src: string; alt?: string }[];
  categories: Term[];
  tags: Term[];
  attributes: { name: string; terms?: { name: string }[] }[];
  variations: { id: number; attributes: { name: string; value: string }[] }[];
  is_in_stock: boolean;
};

const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
const clean = (s: string) => decode(s).replace(/\s+/g, " ").trim();

async function fetchAll(currency: "INR" | "USD"): Promise<WooProduct[]> {
  const rows: WooProduct[] = [];
  let expected = 0;
  for (let page = 1; ; page++) {
    const r = await getJson<WooProduct[]>(`/wp-json/wc/store/v1/products?per_page=${PER_PAGE}&page=${page}&orderby=id&order=asc&currency=${currency}`);
    expected = r.total;
    rows.push(...r.data);
    console.log(`${currency} page ${page}/${r.pages}: ${r.data.length} products`);
    if (page >= r.pages || !r.data.length) break;
  }
  const unique = [...new Map(rows.map((p) => [p.id, p])).values()];
  if (unique.length !== expected) throw new Error(`Incomplete catalogue: got ${unique.length} of ${expected}. Nothing written.`);
  const wrong = unique.filter((p) => p.prices.currency_code !== currency).length;
  if (wrong) throw new Error(`${wrong} products were not quoted in ${currency}. Nothing written.`);
  return unique;
}

function money(p: Prices) {
  const unit = 10 ** p.currency_minor_unit;
  const price = (Number(p.price) / unit).toFixed(2);
  const regular = (Number(p.regular_price) / unit).toFixed(2);
  return { price, regular: Number(regular) > Number(price) ? regular : null };
}

async function main() {
  const extractedAt = new Date().toISOString();
  const categories = (await getJson<(Term & { count: number })[]>("/wp-json/wc/store/v1/products/categories?per_page=100")).data;
  const inr = await fetchAll("INR");
  const usd = new Map((await fetchAll("USD")).map((p) => [p.id, money(p.prices)]));

  // Hundreds of products share the same description, so each distinct text is stored once.
  const descriptions: Record<string, string> = {};
  const ref = (html: string) => {
    const key = createHash("sha256").update(html).digest("hex").slice(0, 12);
    descriptions[key] = html;
    return key;
  };

  const products = inr.map((p) => {
    const title = clean(p.name);
    const parsed = parseOfficialTitle(title);
    const m = money(p.prices);
    const base = { price: m.price, compareAtPrice: m.regular, currency: "INR", sourceAvailable: p.is_in_stock, weightGrams: null };
    const variants = p.variations.length
      ? p.variations.map((v) => ({ sourceVariantId: `rd-${v.id}`, title: v.attributes.map((a) => a.value).join(" / "), sku: null as string | null, option1: v.attributes[0]?.value ?? null, option2: v.attributes[1]?.value ?? null, option3: null, ...base }))
      : [{ sourceVariantId: `rd-${p.id}`, title: "Default Title", sku: clean(p.sku) || null, option1: null, option2: null, option3: null, ...base }];
    const isBikeKit = parsed.family === "POWERTRONIC_ECU" || parsed.family.startsWith("FUELX");
    const reviewFlags: string[] = [];
    if (!clean(p.sku)) reviewFlags.push("missing_sku");
    if (!p.images.length) reviewFlags.push("no_images");
    if (!(Number(m.price) > 0)) reviewFlags.push("price_missing");
    if (!clean(p.description.replace(/<[^>]+>/g, " "))) reviewFlags.push("missing_description");
    if (isBikeKit && (!parsed.manufacturer || !parsed.model)) reviewFlags.push("fitment_unclear");
    if (isBikeKit && !parsed.yearLabel) reviewFlags.push("no_years");
    if (parsed.family === "OTHER") reviewFlags.push("not_a_performance_part");
    if (!p.is_in_stock) reviewFlags.push("source_out_of_stock");
    return {
      sourceProductId: p.id,
      handle: p.slug,
      title,
      vendor: "Race Dynamics",
      productType: parsed.family,
      tags: p.tags.map((t) => clean(t.name)),
      collections: p.categories.map((c) => ({ handle: c.slug, title: clean(c.name) })),
      sourceUrl: p.permalink,
      descriptionRef: ref(p.description),
      shortDescriptionRef: ref(p.short_description),
      priceUsd: usd.get(p.id)?.price ?? null,
      options: p.attributes.map((a) => ({ name: a.name, values: (a.terms ?? []).map((t) => clean(t.name)) })),
      variants,
      images: p.images.map((im, i) => ({ position: i + 1, url: im.src, width: null, height: null, alt: clean(im.alt ?? "") || null })),
      specs: {},
      compatibility: parsed.manufacturer && parsed.model ? [{ make: parsed.manufacturer, model: parsed.model, yearFrom: parsed.yearFrom, yearTo: parsed.yearTo, evidence: title, confidence: "explicit" }] : [],
      fitment: parsed,
      reviewFlags,
      extractedAt,
    };
  });

  const count = (keys: string[]) => {
    const m: Record<string, number> = {};
    for (const k of keys) m[k] = (m[k] ?? 0) + 1;
    return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]));
  };
  const families = count(products.map((p) => p.productType));
  const flags = count(products.flatMap((p) => p.reviewFlags));
  const makers = count(products.flatMap((p) => (p.fitment.manufacturer ? [p.fitment.manufacturer] : [])));
  const prices = count(products.map((p) => `${p.productType} INR ${p.variants[0].price}`));
  const distinctImages = new Set(products.flatMap((p) => p.images.map((i) => i.url))).size;
  const imageRecords = products.reduce((n, p) => n + p.images.length, 0);

  mkdirSync(resolve("data"), { recursive: true });
  const file = {
    source: { name: "Race Dynamics (powertronicecu.com)", url: BASE, method: "Public WooCommerce Store API: /wp-json/wc/store/v1/products (currency=INR and currency=USD)" },
    extractedAt,
    requestCount,
    currency: "INR",
    categories: categories.map((c) => ({ slug: c.slug, name: clean(c.name), count: c.count })),
    totals: { products: products.length, families, flags, prices, distinctImages, imageRecords },
    descriptions,
    products,
  };
  writeFileSync(resolve("data/race-dynamics-products.json"), JSON.stringify(file, null, 1), "utf8");

  const esc = (v: unknown) => (/[",\r\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
  const header = "source_id,family,title,manufacturer,model,configuration,years,price_inr,price_usd,source_in_stock,images,source_url,flags";
  const rows = products.map((p) =>
    [p.sourceProductId, p.productType, p.title, p.fitment.manufacturer, p.fitment.model, p.fitment.configuration, p.fitment.yearLabel, p.variants[0].price, p.priceUsd, p.variants[0].sourceAvailable, p.images.length, p.sourceUrl, p.reviewFlags.join("|")].map(esc).join(","),
  );
  // leading byte order mark so Excel opens the file as UTF-8
  writeFileSync(resolve("data/race-dynamics-products.csv"), String.fromCharCode(0xfeff) + [header, ...rows].join("\r\n") + "\r\n", "utf8");

  const table = (o: Record<string, number>, h: string) => [`| ${h} | Count |`, "|---|---|", ...Object.entries(o).map(([k, v]) => `| ${k} | ${v} |`), ""].join("\n");
  const doc = [
    "# Race Dynamics (PowerTRONIC and FuelX): catalogue extraction",
    "",
    `Extracted ${extractedAt} from ${BASE} with ${requestCount} requests. Review data only; nothing is published automatically.`,
    "",
    `- Products: ${products.length}, the complete public store catalogue.`,
    `- Images: ${distinctImages} distinct files, used ${imageRecords} times. None were downloaded by the extraction.`,
    "- Prices are the store's own INR prices, with USD alongside. They are source data, not Onespot prices and not a replacement for the 2026 PDF price list.",
    "",
    "## Product families",
    "",
    table(families, "Family"),
    "## Published prices",
    "",
    table(prices, "Family and price"),
    "## Manufacturers",
    "",
    table(makers, "Manufacturer"),
    "## Review flags",
    "",
    table(flags, "Flag"),
    "## Usage notice",
    "",
    "Titles, descriptions and photos belong to Race Dynamics and need its permission before they are republished. This extraction implies no dealership or partnership.",
    "",
  ].join("\n");
  writeFileSync(resolve("docs/RACE_DYNAMICS_CATALOGUE_AUDIT.md"), doc, "utf8");

  console.log(JSON.stringify({ requestCount, products: products.length, families, prices, flags, makers, distinctImages }, null, 1));
  for (const p of products.filter((x) => x.reviewFlags.includes("fitment_unclear") || x.reviewFlags.includes("no_years"))) console.log("CHECK", p.title);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
