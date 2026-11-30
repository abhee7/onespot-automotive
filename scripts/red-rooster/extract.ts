/**
 * Red Rooster Performance public catalogue extractor (review data only).
 * Run: npx tsx scripts/red-rooster/extract.ts
 *
 * - Reads only public Shopify catalogue JSON (allowed by robots.txt).
 * - Sequential requests, >= 1.2s apart, honest User-Agent, hard request cap.
 * - Stops immediately on 429/403/captcha. Never downloads images.
 * - Nothing here is published; all output is source data for admin review.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const BASE = "https://redroosterperformance.com";
const UA = "OnespotCatalogueAudit/1.0 (+catalogue review for a motorcycle accessories retailer)";
const DELAY_MS = 1250;
const MAX_REQUESTS = 200;
const ROOT = resolve(process.cwd());

let requestCount = 0;
let lastRequestAt = 0;
const requestLog: { path: string; status: number }[] = [];
const blocked: { path: string; status: number; note: string }[] = [];

class BlockedError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(path: string, accept = "application/json"): Promise<{ status: number; body: string }> {
  if (/^\/(admin|cart|checkout|checkouts|orders|account)(\/|$|\?)/.test(path)) {
    throw new Error("Refusing disallowed path " + path);
  }
  if (requestCount >= MAX_REQUESTS) throw new Error("Request budget exhausted");
  const wait = lastRequestAt + DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
  requestCount++;
  const res = await fetch(BASE + path, { headers: { "User-Agent": UA, Accept: accept } });
  const body = await res.text();
  requestLog.push({ path, status: res.status });
  if (res.status === 429 || res.status === 403 || /captcha|are you a robot/i.test(body.slice(0, 4000))) {
    blocked.push({ path, status: res.status, note: "blocked/rate-limited; extraction stopped" });
    throw new BlockedError(`Blocked on ${path}: HTTP ${res.status}`);
  }
  return { status: res.status, body };
}

async function getJson<T>(path: string): Promise<T | null> {
  const { status, body } = await get(path);
  if (status !== 200) {
    blocked.push({ path, status, note: "non-200 response" });
    return null;
  }
  try {
    return JSON.parse(body) as T;
  } catch {
    blocked.push({ path, status, note: "response was not JSON" });
    return null;
  }
}

/* ---------- text helpers ---------- */
function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function htmlToText(html: string): string {
  if (!html) return "";
  let s = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/(td|th)>/gi, "\t")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|ul|ol|table)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  s = decodeEntities(s);
  return s
    .split("\n")
    .map((l) => l.replace(/[  ]+/g, " ").replace(/\t\s*$/, "").trim())
    .filter(Boolean)
    .join("\n");
}

/* ---------- specs ---------- */
function parseSpecs(text: string): { specs: Record<string, string>; specsRaw: string[] } {
  const specs: Record<string, string> = {};
  const specsRaw: string[] = [];
  for (const line of text.split("\n")) {
    let label = "";
    let value = "";
    if (line.includes("\t")) {
      const cells = line.split("\t").map((c) => c.trim()).filter(Boolean);
      if (cells.length === 2) [label, value] = cells;
      else continue;
    } else {
      const m = line.match(/^[-•*\s]*([A-Za-z][A-Za-z0-9 /&()'.-]{1,40}?)\s*:\s*(\S.*)$/);
      if (!m) continue;
      label = m[1].trim();
      value = m[2].trim();
    }
    if (!label || !value || label.length > 40 || /^https?$/i.test(label)) continue;
    if (value.length > 300) continue;
    specsRaw.push(line.replace(/\t/g, ": "));
    if (!(label in specs)) specs[label] = value;
  }
  return { specs, specsRaw };
}

/* ---------- compatibility ---------- */
interface ModelDef { make: string; model: string; re: RegExp }
const M = (make: string, model: string, re: string): ModelDef => ({ make, model, re: new RegExp(re, "i") });
const MODELS: ModelDef[] = [
  M("Royal Enfield", "Interceptor 650", "\\binterceptor(?:\\s*(?:int)?\\s*650)?\\b"),
  M("Royal Enfield", "Continental GT 650", "\\bcontinental\\s*gt(?:\\s*650)?\\b|\\bcont\\.?\\s*gt\\b"),
  M("Royal Enfield", "Super Meteor 650", "\\bsuper\\s*meteor(?:\\s*650)?\\b"),
  M("Royal Enfield", "Shotgun 650", "\\bshotgun(?:\\s*650)?\\b"),
  M("Royal Enfield", "Himalayan 450", "\\bhimalayan(?:\\s*450)?\\b"),
  M("Royal Enfield", "Guerrilla 450", "\\bguerrilla(?:\\s*450)?\\b"),
  M("Royal Enfield", "Bear 650", "\\bbear\\s*650\\b"),
  M("Royal Enfield", "Classic 350", "\\bclassic\\s*(?:350|500)\\b"),
  M("Royal Enfield", "Bullet 350", "\\bbullet\\s*(?:350|500)\\b"),
  M("Royal Enfield", "Hunter 350", "\\bhunter\\s*350\\b"),
  M("Royal Enfield", "Meteor 350", "(?<!super\\s)\\bmeteor\\s*350\\b"),
  M("Royal Enfield", "Thunderbird 350", "\\bthunderbird(?:\\s*(?:350|500)x?)?\\b"),
  M("Royal Enfield", "Scram 411", "\\bscram(?:\\s*411)?\\b"),
  M("Royal Enfield", "Himalayan 411", "\\bhimalayan\\s*411\\b"),
  M("KTM", "Duke 390", "\\b(?:390\\s*duke|duke\\s*390)\\b"),
  M("KTM", "Duke 250", "\\b(?:250\\s*duke|duke\\s*250)\\b"),
  M("KTM", "Duke 200", "\\b(?:200\\s*duke|duke\\s*200)\\b"),
  M("KTM", "Duke 125", "\\b(?:125\\s*duke|duke\\s*125)\\b"),
  M("KTM", "RC 390", "\\brc\\s*390\\b"),
  M("KTM", "RC 200", "\\brc\\s*200\\b"),
  M("KTM", "Adventure 390", "\\b(?:390\\s*adventure|adventure\\s*390)\\b"),
  M("KTM", "Adventure 250", "\\b(?:250\\s*adventure|adventure\\s*250)\\b"),
  M("Bajaj", "Dominar 400", "\\bdominar(?:\\s*(?:400|250))?\\b"),
  M("Bajaj", "Pulsar", "\\bpulsar(?:\\s*(?:ns|rs|n)?\\s*\\d{3})?\\b"),
  M("TVS", "Apache RTR 310", "\\b(?:apache\\s*)?(?:rtr|rr)\\s*310\\b"),
  M("TVS", "Apache RTR 200", "\\bapache(?:\\s*rtr)?\\s*(?:200|160|180)\\b"),
  M("Yamaha", "R15", "\\br15(?:\\s*v?\\d)?\\b"),
  M("Yamaha", "MT-15", "\\bmt[- ]?15\\b"),
  M("Yamaha", "FZ", "\\bfz[- ]?(?:s|x)?(?:\\s*v?\\d)?\\b"),
  M("Honda", "CB350", "\\bcb\\s*350\\b|\\bh'?ness\\b"),
  M("Honda", "CB300R", "\\bcb\\s*300\\s*r\\b"),
  M("Triumph", "Speed 400", "\\bspeed\\s*400\\b"),
  M("Triumph", "Scrambler 400 X", "\\bscrambler\\s*400\\b"),
  M("Harley-Davidson", "X440", "\\bx\\s*440\\b"),
  M("Kawasaki", "Ninja 300", "\\bninja\\s*(?:300|400|650|zx-?\\d+r?)\\b"),
  M("Jawa", "42", "\\bjawa\\s*42\\b"),
  M("Husqvarna", "Svartpilen 250", "\\bsvartpilen(?:\\s*\\d{3})?\\b"),
  M("Husqvarna", "Vitpilen 250", "\\bvitpilen(?:\\s*\\d{3})?\\b"),
];
const MAKES = ["Royal Enfield", "KTM", "Bajaj", "TVS", "Yamaha", "Honda", "Triumph", "Harley-Davidson", "Kawasaki", "Jawa", "Husqvarna", "Suzuki", "Hero", "Ducati", "BMW", "Benelli", "Yezdi", "Aprilia", "Mahindra"];
const MAKE_ALIASES: [RegExp, string][] = [
  [/\broyal\s*enfield\b|\bRE\b/i, "Royal Enfield"],
  [/\bKTM\b/i, "KTM"], [/\bbajaj\b/i, "Bajaj"], [/\bTVS\b/i, "TVS"], [/\byamaha\b/i, "Yamaha"],
  [/\bhonda\b/i, "Honda"], [/\btriumph\b/i, "Triumph"], [/\bharley/i, "Harley-Davidson"],
  [/\bkawasaki\b/i, "Kawasaki"], [/\bjawa\b/i, "Jawa"], [/\bhusqvarna\b/i, "Husqvarna"],
  [/\bsuzuki\b/i, "Suzuki"], [/\bhero\b/i, "Hero"], [/\bducati\b/i, "Ducati"], [/\bBMW\b/, "BMW"],
  [/\bbenelli\b/i, "Benelli"], [/\byezdi\b/i, "Yezdi"], [/\baprilia\b/i, "Aprilia"], [/\bmahindra\b/i, "Mahindra"],
];

interface Compat { make: string; model: string; yearFrom: number | null; yearTo: number | null; evidence: string; confidence: "explicit" | "inferred" }

function normYear(y: string): number { const n = Number(y); return n < 100 ? 2000 + n : n; }

function detectCompat(sources: { label: string; text: string }[]): Compat[] {
  const out = new Map<string, Compat>();
  const add = (c: Compat) => {
    const key = `${c.make}|${c.model}`;
    const prev = out.get(key);
    if (!prev || (prev.confidence === "inferred" && c.confidence === "explicit") || (prev.yearFrom == null && c.yearFrom != null)) out.set(key, c);
  };
  for (const { text } of sources) {
    if (!text) continue;
    const flat = text.replace(/\s+/g, " ");
    for (const def of MODELS) {
      const re = new RegExp(def.re.source, "gi");
      let m: RegExpExecArray | null;
      while ((m = re.exec(flat))) {
        const start = Math.max(0, m.index - 30);
        const before = flat.slice(start, m.index);
        const makeNear = MAKE_ALIASES.find(([r, mk]) => mk === def.make && r.test(before + " " + m![0]));
        // avoid ambiguous short model words matching without the make
        if (!makeNear && /^(Pulsar|FZ|R15|42)$/.test(def.model) && def.make !== "Yamaha") continue;
        const winEnd = Math.min(flat.length, m.index + m[0].length + 60);
        const after = flat.slice(m.index + m[0].length, winEnd);
        let yearFrom: number | null = null;
        let yearTo: number | null = null;
        const yr = after.match(/\(?\b(20\d{2})\s*(?:-|–|to|till|through)\s*(20\d{2}|\d{2})\b/i);
        const yp = after.match(/\b(20\d{2})\s*(?:\+|onwards|and above)/i);
        if (yr) { yearFrom = normYear(yr[1]); yearTo = normYear(yr[2]); }
        else if (yp) { yearFrom = normYear(yp[1]); }
        const evStart = makeNear ? Math.max(0, m.index - 30) : Math.max(0, m.index - 10);
        const evidence = flat.slice(evStart, Math.min(flat.length, m.index + m[0].length + 40)).trim().slice(0, 120);
        add({ make: def.make, model: def.model, yearFrom, yearTo, evidence, confidence: makeNear ? "explicit" : "inferred" });
      }
    }
    // generic make + model-with-digit fallback (explicit)
    for (const make of MAKES) {
      const re = new RegExp(`\\b${make.replace(/[-]/g, "[- ]?")}\\s+((?:[A-Za-z]+\\s+)?[A-Za-z]*\\d[\\w-]*(?:\\s+(?:\\d{3}|[A-Z]{1,3}))?)`, "g");
      let m: RegExpExecArray | null;
      while ((m = re.exec(flat))) {
        const model = m[1].replace(/\s+(for|with|and|in|the|set|kit)$/i, "").trim();
        if (/^\d{4}$/.test(model) || /^\d+\s*(mm|kg|g|v|w|hp|db)\b/i.test(model)) continue;
        if (!model || [...out.values()].some((c) => c.make === make && (model.toLowerCase().includes(c.model.toLowerCase()) || c.model.toLowerCase().includes(model.toLowerCase())))) continue;
        add({ make, model, yearFrom: null, yearTo: null, evidence: flat.slice(Math.max(0, m.index), Math.min(flat.length, m.index + m[0].length + 40)).trim().slice(0, 120), confidence: "explicit" });
      }
    }
  }
  return [...out.values()];
}

/* ---------- types ---------- */
interface ShopImage { id: number; position: number; src: string; width: number; height: number; alt: string | null }
interface ShopVariant { id: number; title: string; sku: string | null; price: string; compare_at_price: string | null; available: boolean; option1: string | null; option2: string | null; option3: string | null; grams?: number; requires_shipping: boolean }
interface ShopProduct { id: number; title: string; handle: string; body_html: string | null; published_at: string | null; created_at: string; updated_at: string; vendor: string; product_type: string; tags: string[] | string; variants: ShopVariant[]; images: ShopImage[]; options: { name: string; position: number; values: string[] }[] }
interface ShopCollection { id: number; handle: string; title: string; updated_at?: string; published_at?: string; products_count: number }

async function paginate<T>(pathFor: (page: number) => string, key: string, maxPages = 40): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const data = await getJson<Record<string, T[]>>(pathFor(page));
    const items = data?.[key] ?? [];
    if (!items.length) break;
    all.push(...items);
    if (items.length < 250) break; // final page
  }
  return all;
}

/* ---------- main ---------- */
async function main() {
  const extractedAt = new Date().toISOString();
  let stoppedEarly: string | null = null;
  let collections: ShopCollection[] = [];
  let products: ShopProduct[] = [];
  const collectionMap = new Map<number, { handle: string; title: string }[]>();
  let currency = "";
  let currencySource = "";

  try {
    collections = await paginate<ShopCollection>((p) => `/collections.json?limit=250&page=${p}`, "collections");
    products = await paginate<ShopProduct>((p) => `/collections/all/products.json?limit=250&page=${p}`, "products");

    for (const c of collections) {
      if (c.handle === "all") continue;
      const cps = await paginate<ShopProduct>((p) => `/collections/${c.handle}/products.json?limit=250&page=${p}`, "products");
      (c as ShopCollection & { _actual?: number })._actual = cps.length;
      for (const p of cps) {
        const arr = collectionMap.get(p.id) ?? [];
        arr.push({ handle: c.handle, title: c.title });
        collectionMap.set(p.id, arr);
      }
    }

    // Currency: shop meta (public) then JSON-LD on one product page
    const meta = await getJson<{ currency?: string }>("/meta.json");
    if (meta?.currency) { currency = meta.currency; currencySource = "/meta.json"; }
    if (products[0]) {
      const page = await get(`/products/${products[0].handle}`, "text/html");
      const ld = [...page.body.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
      for (const m of ld) {
        const cur = m[1].match(/"priceCurrency"\s*:\s*"([A-Z]{3})"/);
        if (cur) { if (!currency) { currency = cur[1]; currencySource = "product JSON-LD priceCurrency"; } else if (currency !== cur[1]) currencySource += ` (JSON-LD says ${cur[1]})`; break; }
      }
    }
  } catch (e) {
    if (e instanceof BlockedError) stoppedEarly = e.message;
    else throw e;
  }
  if (!currency) currency = "";

  const uniq = new Map<number, ShopProduct>();
  for (const p of products) uniq.set(p.id, p);
  products = [...uniq.values()];

  const out = products.map((p) => {
    const tags = Array.isArray(p.tags) ? p.tags : String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean);
    const descHtml = p.body_html ?? "";
    const descText = htmlToText(descHtml);
    const { specs, specsRaw } = parseSpecs(descText);
    const compatibility = detectCompat([
      { label: "title", text: p.title },
      { label: "tags", text: tags.join(" , ") },
      { label: "description", text: descText },
    ]);
    const variants = p.variants.map((v) => ({
      sourceVariantId: v.id,
      title: v.title,
      sku: v.sku || null,
      price: v.price ?? null,
      compareAtPrice: v.compare_at_price || null,
      currency: currency || null,
      sourceAvailable: v.available,
      option1: v.option1, option2: v.option2, option3: v.option3,
      weightGrams: v.grams && v.grams > 0 ? v.grams : null,
      requiresShipping: v.requires_shipping,
    }));
    const flags: string[] = [];
    if (variants.some((v) => !v.sku)) flags.push("missing_sku");
    if (!descText) flags.push("missing_description");
    if (!p.images.length) flags.push("no_images");
    if (!compatibility.length) flags.push("no_compatibility");
    if (variants.length > 1) flags.push("multi_variant");
    if (variants.some((v) => v.price == null || v.price === "" || Number(v.price) === 0)) flags.push("price_missing");
    if (!Object.keys(specs).length) flags.push("no_specs");
    if (/\+\s*\d+(\.\d+)?\s*(hp|bhp|ps|nm)\b|\bd\s?b\s?a?\b\s*\d|\b\d+\s*d\s?b\b|\bdyno\b|\bhomologat|\bARAI\b|\bapproved\b|\bcertified\b|\blegal\b|\bguarantee/i.test(descText)) flags.push("description_has_claims");
    const blocking = ["missing_sku", "missing_description", "no_images", "price_missing", "no_compatibility"].filter((f) => flags.includes(f));
    const missingFields: string[] = [];
    if (!p.vendor) missingFields.push("vendor");
    if (!p.product_type) missingFields.push("productType");
    if (!tags.length) missingFields.push("tags");
    if (!descText) missingFields.push("sourceDescription");
    if (!p.images.length) missingFields.push("images");
    if (variants.some((v) => !v.sku)) missingFields.push("sku");
    if (variants.every((v) => v.weightGrams == null)) missingFields.push("weightGrams");
    if (!Object.keys(specs).length) missingFields.push("specs");
    if (!compatibility.length) missingFields.push("compatibility");
    const cols = collectionMap.get(p.id) ?? [];
    return {
      sourceProductId: p.id,
      handle: p.handle,
      slug: p.handle,
      title: p.title,
      vendor: p.vendor || null,
      productType: p.product_type || null,
      tags,
      collections: cols,
      sourceUrl: `${BASE}/products/${p.handle}`,
      sourceDescriptionHtml: descHtml,
      sourceDescriptionText: descText,
      options: p.options.map((o) => ({ name: o.name, values: o.values })),
      variants,
      images: p.images.map((i) => ({ position: i.position, url: i.src, width: i.width, height: i.height, alt: i.alt })),
      specs,
      specsRaw,
      compatibility,
      compatibilityNote: "All compatibility entries are unverified fitment derived from source text.",
      sourcePublishedAt: p.published_at,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      extractedAt,
      missingFields,
      reviewFlags: flags,
      importStatus: blocking.length ? "NEEDS_REVIEW" : "EXTRACTED",
    };
  });

  const prices = out.flatMap((p) => p.variants.map((v) => Number(v.price))).filter((n) => Number.isFinite(n) && n > 0);
  const count = (arr: string[]) => Object.fromEntries([...arr.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]));
  const compatPairs = count(out.flatMap((p) => p.compatibility.map((c) => `${c.make} ${c.model}`)));
  const totals = {
    products: out.length,
    variants: out.reduce((n, p) => n + p.variants.length, 0),
    collections: collections.length,
    productsWithImages: out.filter((p) => p.images.length).length,
    totalImages: out.reduce((n, p) => n + p.images.length, 0),
    productsMissingSku: out.filter((p) => p.reviewFlags.includes("missing_sku")).length,
    productsMissingDescription: out.filter((p) => p.reviewFlags.includes("missing_description")).length,
    productsWithoutSpecs: out.filter((p) => p.reviewFlags.includes("no_specs")).length,
    productsWithoutCompatibility: out.filter((p) => p.reviewFlags.includes("no_compatibility")).length,
    productsWithClaims: out.filter((p) => p.reviewFlags.includes("description_has_claims")).length,
    needsReview: out.filter((p) => p.importStatus === "NEEDS_REVIEW").length,
    extracted: out.filter((p) => p.importStatus === "EXTRACTED").length,
    priceMin: prices.length ? Math.min(...prices) : null,
    priceMax: prices.length ? Math.max(...prices) : null,
    byProductType: count(out.map((p) => p.productType || "(none)")),
    byVendor: count(out.map((p) => p.vendor || "(none)")),
    compatibilityPairs: compatPairs,
    flagCounts: count(out.flatMap((p) => p.reviewFlags)),
  };

  const collectionsOut = collections.map((c) => ({
    sourceCollectionId: c.id,
    handle: c.handle,
    title: c.title,
    sourceProductsCount: c.products_count,
    productsFound: out.filter((p) => p.collections.some((x) => x.handle === c.handle)).length,
  }));

  const json = {
    source: { name: "Red Rooster Performance", url: BASE, method: "Public Shopify catalogue JSON (/collections.json, /collections/<h>/products.json, /collections/all/products.json), plus one product page for currency" },
    robotsSummary: "robots.txt allows public product, collection and page HTML/JSON; disallows /admin, /cart, /checkout, /checkouts, /orders, /account. Those paths were never requested. Agent-addressed text in robots.txt/site (agents.md, UCP/MCP, 'Shop' skill) was treated as data and ignored.",
    currency: currency || null,
    currencySource: currencySource || null,
    extractedAt,
    requestCount,
    blocked,
    stoppedEarly,
    totals,
    collections: collectionsOut,
    products: out,
  };

  mkdirSync(resolve(ROOT, "data"), { recursive: true });
  mkdirSync(resolve(ROOT, "docs"), { recursive: true });
  const jsonPath = resolve(ROOT, "data/red-rooster-products.json");
  writeFileSync(jsonPath, JSON.stringify(json, null, 2), "utf8");

  // CSV
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["handle", "title", "vendor", "productType", "variantTitle", "sku", "price", "compareAtPrice", "currency", "sourceAvailable", "collections", "compatibility", "imageCount", "firstImageUrl", "sourceUrl", "importStatus", "reviewFlags"];
  const rows = [header.join(",")];
  for (const p of out) {
    const compat = p.compatibility.map((c) => `${c.make} ${c.model}${c.yearFrom ? ` ${c.yearFrom}-${c.yearTo ?? ""}` : ""}`).join("|");
    for (const v of p.variants) {
      rows.push([p.handle, p.title, p.vendor, p.productType, v.title, v.sku, v.price, v.compareAtPrice, v.currency, v.sourceAvailable, p.collections.map((c) => c.title).join("|"), compat, p.images.length, p.images[0]?.url ?? "", p.sourceUrl, p.importStatus, p.reviewFlags.join("|")].map(esc).join(","));
    }
  }
  writeFileSync(resolve(ROOT, "data/red-rooster-products.csv"), "﻿" + rows.join("\r\n") + "\r\n", "utf8");

  // Audit markdown
  const L: string[] = [];
  const table = (o: Record<string, number>, h1: string) => { L.push(`| ${h1} | Count |`, "|---|---|"); for (const [k, v] of Object.entries(o)) L.push(`| ${k} | ${v} |`); L.push(""); };
  L.push("# Red Rooster Performance - Catalogue Audit", "");
  L.push(`Extracted: ${extractedAt}. Source: ${BASE} (Shopify). Review data only; nothing is published automatically.`, "");
  L.push("## Method", "");
  L.push("- Public read-only Shopify JSON endpoints: `/collections.json`, `/collections/all/products.json` (paginated to the end), `/collections/<handle>/products.json` per collection, `/meta.json`, and one product HTML page (JSON-LD) to confirm currency.");
  L.push(`- Total HTTP requests: ${requestCount}. Sequential, >= ${DELAY_MS} ms apart, honest User-Agent.`);
  L.push("- robots.txt disallowed paths (/admin, /cart, /checkout, /checkouts, /orders, /account) were never requested. Agent-addressed text on the site was treated as data and not acted on.");
  L.push(`- Blocked or refused responses: ${blocked.length ? blocked.map((b) => `${b.path} (HTTP ${b.status}, ${b.note})`).join("; ") : "none"}.`);
  if (stoppedEarly) L.push(`- **Stopped early:** ${stoppedEarly}`);
  L.push(`- Currency: ${currency || "unknown"} (${currencySource || "not determined"}). Prices are the source's published prices, not Onespot cost or selling prices.`);
  L.push("- No images were downloaded; only URL, size and alt metadata are recorded. `sourceAvailable` is the source's own flag, not Onespot stock.", "");
  L.push("## Totals", "");
  L.push("| Metric | Value |", "|---|---|");
  L.push(`| Products | ${totals.products} |`, `| Variants | ${totals.variants} |`, `| Collections | ${totals.collections} |`);
  L.push(`| Products with images | ${totals.productsWithImages} (${totals.totalImages} image records) |`);
  L.push(`| Products missing SKU (any variant) | ${totals.productsMissingSku} |`, `| Products missing description | ${totals.productsMissingDescription} |`);
  L.push(`| Products with no parsed specs | ${totals.productsWithoutSpecs} |`, `| Products with no compatibility detected | ${totals.productsWithoutCompatibility} |`);
  L.push(`| Products with performance/legal claim wording | ${totals.productsWithClaims} |`);
  L.push(`| EXTRACTED / NEEDS_REVIEW | ${totals.extracted} / ${totals.needsReview} |`, "");
  L.push("## Price range (source, per variant)", "", totals.priceMin == null ? "No prices." : `${currency} ${totals.priceMin} to ${currency} ${totals.priceMax}.`, "");
  L.push("## Collections", "", "| Handle | Title | Source count | Products found |", "|---|---|---|---|");
  for (const c of collectionsOut) L.push(`| ${c.handle} | ${c.title} | ${c.sourceProductsCount} | ${c.productsFound} |`);
  L.push("", "## Product types", "");
  table(totals.byProductType, "Type");
  L.push("## Vendors", "");
  table(totals.byVendor, "Vendor");
  L.push("## Compatibility summary (unverified fitment)", "");
  L.push(`${Object.keys(compatPairs).length} distinct make/model pairs detected from titles, tags and descriptions.`, "");
  table(compatPairs, "Make / model");
  L.push("## Review flags", "");
  table(totals.flagCounts, "Flag");
  L.push("## Products needing review", "");
  const nr = out.filter((p) => p.importStatus === "NEEDS_REVIEW");
  L.push(`${nr.length} products. Blocking reasons only (see flag counts for others).`, "");
  L.push("| Handle | Reasons |", "|---|---|");
  for (const p of nr.slice(0, 150)) L.push(`| ${p.handle} | ${p.reviewFlags.filter((f) => ["missing_sku", "missing_description", "no_images", "price_missing", "no_compatibility"].includes(f)).join(", ")} |`);
  if (nr.length > 150) L.push(`| ... | ${nr.length - 150} more in the JSON (importStatus = NEEDS_REVIEW) |`);
  L.push("", "## Usage notice", "");
  L.push("Every description, title and image reference here is Red Rooster Performance's material. Permission from the rights holder is required before republishing any of it on the Onespot site. This extraction implies no reseller, dealer or partnership relationship with Red Rooster Performance or its brands.");
  writeFileSync(resolve(ROOT, "docs/RED_ROOSTER_CATALOGUE_AUDIT.md"), L.join("\n") + "\n", "utf8");

  console.log(JSON.stringify({ requestCount, stoppedEarly, currency, totals: { ...totals, byProductType: undefined, byVendor: undefined, compatibilityPairs: Object.keys(compatPairs).length, flagCounts: totals.flagCounts } }, null, 1));
}

main().catch((e) => { console.error(e); process.exit(1); });
void dirname;
