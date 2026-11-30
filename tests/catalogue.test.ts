import { describe, expect, it } from "vitest";
import { mapCategory } from "@/services/admin/catalogue/category-map";
import { csvEscape, toCsv, CSV_BOM } from "@/services/admin/catalogue/csv";
import { matchDuplicate, type DuplicateCandidate } from "@/services/admin/catalogue/duplicates";
import { buildFitment, normaliseMakeModel, resolveVariantModel } from "@/services/admin/catalogue/fitment";
import { computeConflict } from "@/services/admin/catalogue/conflict";
import { pickProductSku } from "@/services/admin/catalogue/import";
import {
  evaluateStaged,
  firstSentence,
  htmlToText,
  mapVendorToBrandSlug,
  normaliseTitle,
  parsePriceInr,
  stripShopifyImageSize,
  uniqueSlug,
} from "@/services/admin/catalogue/normalise";
import { canPublish, validatePriceInput } from "@/services/admin/pricing";
import type { SourceRecord } from "@/services/admin/catalogue/types";

describe("price parsing", () => {
  it("parses source decimals to whole INR", () => {
    expect(parsePriceInr("16900.00")).toBe(16900);
    expect(parsePriceInr("250")).toBe(250);
    expect(parsePriceInr(13500.4)).toBe(13500);
    expect(parsePriceInr(null)).toBeNull();
    expect(parsePriceInr("")).toBeNull();
    expect(parsePriceInr("abc")).toBeNull();
    expect(parsePriceInr("-5")).toBeNull();
  });
});

describe("vendor and category mapping", () => {
  it("maps all four vendor spellings to the brand", () => {
    for (const v of ["RED ROOSTER PERFORMANCE (INTERNATIONAL) PRIVATE LIMITED", "Red Rooster Performance", "redroosterperformance", "Red Rooster"]) {
      expect(mapVendorToBrandSlug(v)).toBe("red-rooster-performance");
    }
    expect(mapVendorToBrandSlug("Someone Else")).toBeNull();
    expect(mapVendorToBrandSlug(null)).toBeNull();
  });
  const base = { productType: null, tags: [], collections: [] };
  it("maps by product type, tags and collections", () => {
    expect(mapCategory({ ...base, title: "Atlas", productType: "Exhaust" })).toEqual({ slug: "exhaust-systems", guessed: false });
    expect(mapCategory({ ...base, title: "Blaze", productType: "Header Pipe" }).slug).toBe("exhaust-systems");
    expect(mapCategory({ ...base, title: "Altair", collections: [{ handle: "all-exhaust", title: "All Exhaust" }] }).slug).toBe("exhaust-systems");
    expect(mapCategory({ ...base, title: "RRP Helmet", productType: "Helmet" }).slug).toBe("helmets");
    expect(mapCategory({ ...base, title: "RedRooster T-Shirt", productType: "tshirt" }).slug).toBe("riding-gear");
    expect(mapCategory({ ...base, title: "Frame Slider Kit" }).slug).toBe("crash-guards-protection");
    expect(mapCategory({ ...base, title: "LED Indicators" }).slug).toBe("lighting");
    expect(mapCategory({ ...base, title: "Tank Pad" }).slug).toBe("bike-styling");
    expect(mapCategory({ ...base, title: "Luggage Rack" }).slug).toBe("luggage-storage");
  });
  it("falls back to performance-accessories as a guess", () => {
    expect(mapCategory({ ...base, title: "Astral Heat Shield", tags: ["Accessories"] })).toEqual({ slug: "performance-accessories", guessed: true });
  });
});

describe("text cleaning", () => {
  it("converts html to paragraphs and decodes entities", () => {
    expect(htmlToText("<p>Hello &amp; welcome</p><p>Second<br>line</p>")).toBe("Hello & welcome\n\nSecond\nline");
    expect(htmlToText(null)).toBe("");
  });
  it("takes the first sentence, max 160", () => {
    expect(firstSentence("First one. Second one.")).toBe("First one.");
    expect(firstSentence("x ".repeat(200)).length).toBeLessThanOrEqual(160);
  });
  it("strips shopify size suffixes", () => {
    expect(stripShopifyImageSize("https://cdn.shopify.com/s/files/a_600x600.png?v=1&width=300")).toBe("https://cdn.shopify.com/s/files/a.png?v=1");
  });
});

describe("fitment normaliser", () => {
  const n = (make: string, model: string, ev?: string | null) => normaliseMakeModel(make, model, ev);
  it("merges the Honda CB350 family", () => {
    for (const m of ["CB350", "CB 350", "CB 350 H"]) expect(n("Honda", m)).toMatchObject({ ok: true, make: "Honda", model: "CB350" });
    expect(n("Honda", "CB 350 RS")).toMatchObject({ ok: true, model: "CB350RS" });
    expect(n("Honda", "H'ness CB 350")).toMatchObject({ ok: true, model: "CB350" });
  });
  it("merges Scrambler 400 X spellings", () => {
    expect(n("Triumph", "Scrambler 400X")).toMatchObject({ ok: true, model: "Scrambler 400 X" });
    expect(n("Triumph", "Scrambler 400 X")).toMatchObject({ ok: true, model: "Scrambler 400 X" });
  });
  it("strips Bs6", () => {
    expect(n("Yezdi", "Roadster Bs6")).toMatchObject({ ok: true, make: "Yezdi", model: "Roadster" });
  });
  it("maps KTM naming onto the existing database names", () => {
    expect(n("KTM", "Duke 250")).toMatchObject({ model: "250 Duke" });
    expect(n("KTM", "Adventure 390")).toMatchObject({ model: "390 Adventure" });
  });
  it("accepts a truncated letter fragment only when the evidence supports it", () => {
    const ok = n("Royal Enfield", "Classic 650 I", "Royal Enfield Classic 650 Introducing the Red Rooster Performance A");
    expect(ok).toMatchObject({ ok: true, model: "Classic 650" });
    expect(n("Royal Enfield", "Classic 650 P", "Royal Enfield Classic 650 Premium SS304 Stainless Steel Constructio")).toMatchObject({ ok: true, model: "Classic 650" });
    expect(n("Royal Enfield", "Classic 650 I", "something unrelated")).toMatchObject({ ok: false });
    expect(n("Royal Enfield", "Classic 650 I", null)).toMatchObject({ ok: false });
  });
  it("de-duplicates a product's fitment and keeps variant options in notes", () => {
    const f = buildFitment({
      compatibility: [
        { make: "Honda", model: "CB 350", yearFrom: null, yearTo: null, evidence: "ev1" },
        { make: "Honda", model: "CB350", yearFrom: null, yearTo: null, evidence: "ev2" },
        { make: "Royal Enfield", model: "Bullet 350", yearFrom: 2010, yearTo: 2023, evidence: "a" },
        { make: "Royal Enfield", model: "Bullet 350", yearFrom: 2024, yearTo: 2026, evidence: "b" },
        { make: "Royal Enfield", model: "Classic 650 I", yearFrom: null, yearTo: null, evidence: "nothing" },
      ],
      options: [{ name: "Compatibility", values: ["Interceptor 650", "All KTMs"] }],
      variants: [],
    });
    expect(f.entries.map((e) => e.model).sort()).toEqual(["Bullet 350", "CB350", "Interceptor 650"]);
    const bullet = f.entries.find((e) => e.model === "Bullet 350")!;
    expect([bullet.yearFrom, bullet.yearTo]).toEqual([2010, 2026]);
    expect(f.entries.find((e) => e.model === "Interceptor 650")!.notes).toContain("Variant option Compatibility: Interceptor 650");
    expect(f.unclear.length).toBe(2); // Classic 650 I (no evidence) + "All KTMs"
  });
  it("resolves only known variant option values", () => {
    expect(resolveVariantModel("Royal Enfield Classic 350")).toMatchObject({ model: "Classic 350" });
    expect(resolveVariantModel("42 FJ")).toMatchObject({ make: "Jawa", model: "42 FJ" });
    expect(resolveVariantModel("Himalayan")).toBeNull();
  });
});

describe("duplicate matching", () => {
  const cand = (o: Partial<DuplicateCandidate>): DuplicateCandidate => ({
    id: "p1", name: "Something", sku: "S1", sourceUrl: null, sourceName: null, sourceProductId: null, variantSkus: [], variantSourceIds: [], ...o,
  });
  const staged = { sourceUrl: "https://x/products/a", sourceProductId: "10", sourceName: "RRP", title: "Atlas Exhaust - Black", variantSourceIds: ["v1"], skus: ["ABC"] };
  it("matches in order: url, product id, variant id, sku, title", () => {
    expect(matchDuplicate(staged, [cand({ sourceUrl: staged.sourceUrl })])?.reason).toBe("sourceUrl");
    expect(matchDuplicate(staged, [cand({ sourceProductId: "10", sourceName: "RRP" })])?.reason).toBe("sourceProductId");
    expect(matchDuplicate(staged, [cand({ variantSourceIds: ["v1"] })])?.reason).toBe("variantSourceId");
    expect(matchDuplicate(staged, [cand({ variantSkus: ["abc"] })])?.reason).toBe("sku");
    expect(matchDuplicate(staged, [cand({ name: "ATLAS exhaust (matte)" })])?.reason).toBe("title");
    expect(matchDuplicate(staged, [cand({ name: "Other" })])).toBeNull();
  });
  it("ignores its own linked product and same-source title twins", () => {
    expect(matchDuplicate({ ...staged, ownProductId: "p1" }, [cand({ sourceUrl: staged.sourceUrl })])).toBeNull();
    expect(matchDuplicate(staged, [cand({ name: "Atlas Exhaust - Polish", sourceName: "RRP" })])).toBeNull();
  });
  it("normalises titles", () => {
    expect(normaliseTitle("Atlas - Black Finish!")).toBe("atlas");
  });
});

describe("publish checklist", () => {
  const ok = { status: "DRAFT", price: 100, priceApproved: true, description: "x", categoryId: "c", variants: [], images: [{ permission: "UPLOADED" }] };
  it("passes a complete product", () => expect(canPublish(ok)).toEqual({ ok: true, missing: [] }));
  it("lists everything missing", () => {
    const r = canPublish({ ...ok, status: "ARCHIVED", price: 0, priceApproved: false, description: " ", categoryId: null, images: [{ permission: "AUTHORIZED" }] });
    expect(r.ok).toBe(false);
    expect(r.missing).toHaveLength(6);
  });
  it("requires every active variant to be priced", () => {
    expect(canPublish({ ...ok, variants: [{ isActive: true, price: 10 }, { isActive: true, price: 0 }] }).ok).toBe(false);
    expect(canPublish({ ...ok, variants: [{ isActive: true, price: 10 }, { isActive: false, price: 0 }] }).ok).toBe(true);
  });
});

describe("price validation", () => {
  it("accepts integers and rejects bad MRP", () => {
    expect(validatePriceInput({ price: 100, compareAtPrice: 150 }, 0)).toBeNull();
    expect(validatePriceInput({ price: 100, compareAtPrice: 100 }, 0)).toMatch(/greater/);
    expect(validatePriceInput({ price: 10.5 }, 0)).toMatch(/whole/);
    expect(validatePriceInput({ price: -1 }, 0)).toMatch(/whole/);
  });
});

describe("csv", () => {
  it("escapes quotes, commas, newlines and formulas", () => {
    expect(csvEscape('a "b", c')).toBe('"a ""b"", c"');
    expect(csvEscape("line1\nline2")).toBe('"line1\nline2"');
    expect(csvEscape("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvEscape(null)).toBe("");
    expect(csvEscape(["a", "b"])).toBe("a; b");
    expect(csvEscape(42)).toBe("42");
  });
  it("prefixes a UTF-8 BOM", () => {
    expect(toCsv(["a"], [{ a: 1 }]).startsWith(CSV_BOM)).toBe(true);
  });
});

describe("slug and sku helpers", () => {
  it("suffixes on collision", () => {
    expect(uniqueSlug("atlas-black", new Set())).toBe("atlas-black");
    expect(uniqueSlug("atlas-black", new Set(["atlas-black"]))).toBe("atlas-black-2");
    expect(uniqueSlug("atlas-black", new Set(["atlas-black", "atlas-black-2"]))).toBe("atlas-black-3");
  });
  it("picks a free SKU or generates one", () => {
    expect(pickProductSku(["A1", "A2"], "h", new Set())).toEqual({ sku: "A1", generated: false });
    expect(pickProductSku(["A1", "A2"], "h", new Set(["A1"]))).toEqual({ sku: "A2", generated: false });
    expect(pickProductSku([null], "altair-black", new Set())).toEqual({ sku: "RRP-ALTAIR-BLACK", generated: true });
    expect(pickProductSku([null], "altair-black", new Set(["RRP-ALTAIR-BLACK"]))).toEqual({ sku: "RRP-ALTAIR-BLACK-2", generated: true });
  });
});

describe("staging status evaluation", () => {
  const rec = (o: Partial<SourceRecord>): SourceRecord => ({
    sourceProductId: 1, handle: "h", title: "T", vendor: "Red Rooster", productType: "Exhaust", tags: [], collections: [], sourceUrl: "u",
    sourceDescriptionHtml: "<p>Nice.</p>", options: [], variants: [{ sourceVariantId: 1, title: "d", sku: null, price: "100.00", compareAtPrice: null }],
    images: [{ position: 1, url: "https://i/x.png" }], specs: {}, compatibility: [], reviewFlags: [], extractedAt: "2026-01-01T00:00:00Z", ...o,
  });
  const auth = { imagesAuthorized: true, descriptionsAuthorized: true };
  it("is READY when valid and authorised", () => expect(evaluateStaged(rec({}), auth).status).toBe("READY_TO_IMPORT"));
  it("waits for image permission", () => expect(evaluateStaged(rec({}), { ...auth, imagesAuthorized: false }).status).toBe("IMAGE_PERMISSION_PENDING"));
  it("needs review without price or images", () => {
    expect(evaluateStaged(rec({ reviewFlags: ["price_missing"], variants: [{ sourceVariantId: 1, title: "d", sku: null, price: "0.00", compareAtPrice: null }] }), auth).status).toBe("NEEDS_REVIEW");
    expect(evaluateStaged(rec({ reviewFlags: ["no_images"], images: [] }), auth).status).toBe("NEEDS_REVIEW");
  });
  it("leaves the onespot description empty when not authorised", () => {
    const e = evaluateStaged(rec({}), { ...auth, descriptionsAuthorized: false });
    expect(e.mapped.description).toBe("");
    expect(e.flags).toContain("description_not_authorized");
  });
});

describe("conflict detection", () => {
  const linked = { sourceDescriptionHtml: "<p>a</p>", sourcePrice: 100, sourceCompareAtPrice: null, images: [{ sourceUrl: "i1", sortOrder: 0 }], variants: [{ sourceVariantId: "1", title: "d", sourcePrice: 100, sourceCompareAtPrice: null }] };
  const rec = { title: "T", sourceDescriptionHtml: "<p>a</p>", variants: [{ sourceVariantId: 1, title: "d", sku: null, price: "100.00", compareAtPrice: null }], images: [{ position: 1, url: "i1" }] } as unknown as SourceRecord;
  it("returns null when nothing changed", () => expect(computeConflict(rec, "T", linked)).toBeNull());
  it("reports source changes", () => {
    const c = computeConflict({ ...rec, title: "T2", variants: [{ ...rec.variants[0], price: "120.00" }] } as SourceRecord, "T", linked)!;
    expect(Object.keys(c).sort()).toEqual(["sourcePrice", "title", "variants"]);
  });
});
