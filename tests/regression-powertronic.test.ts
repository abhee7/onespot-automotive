// Regression net for the PowerTRONIC family: dataset import, listing sync, publish gate, pricing rights and V3/V4
// separation, run against a small in-memory Prisma stand-in (no database, no network). `it.fails` marks a CONFIRMED BUG:
// the assertion states the correct behaviour and must become a plain `it` once fixed.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: h.db }));

import type { PrismaClient } from "@/generated/prisma/client";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { publishProducts } from "@/services/admin/catalogue/publish";
import { approveSourcePrices } from "@/services/admin/pricing";
import { saveFitment, saveGeneration, setListingPrice, setListingPublished, type Actor } from "@/services/admin/powertronic";
import { importDataset, importFitmentCsv, type PowertronicDataset } from "@/services/admin/powertronic-import";
import { syncPowertronicListings } from "@/services/admin/powertronic-listings";
import { getFitmentsForMotorcycle, getPowertronicCatalog, getPowertronicListingDetail } from "@/services/powertronic";
import { EMPTY_FITMENT, type FitmentInput, type GenerationInput } from "@/validations/powertronic";

// ───────────────────────── in-memory Prisma stand-in: only the filters these services use
type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;
type Args = { where?: Where; data?: unknown };
const MODELS = ["product", "productImage", "productVariant", "brand", "category", "motorcycleBrand", "motorcycle", "performanceFitment", "performanceFitmentChange", "compatibility", "importBatch", "importLog", "priceChangeLog", "sourceProduct"] as const;
type Model = (typeof MODELS)[number];

const DEFAULTS: Partial<Record<Model, object>> = {
  product: { onespotEditedAt: null, sourcePrice: null, sourceCompareAtPrice: null, compareAtPrice: null, publishedAt: null, isActive: true, status: "DRAFT", priceApproved: false, price: 0, tags: [], specs: [] },
  performanceFitment: {
    onespotEditedAt: null, listingProductId: null, motorcycleId: null, generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", generationSourceUrls: [], generationNotes: null, officialProductUrl: null,
    mrpVerification: "PDF_ONLY", mrpConfirmedAt: null, officialMrp: null, discrepancyNotes: null, pdfFile: null, pdfPage: null, priceExtractedAt: null, sourceUrl: null, lastVerifiedAt: null, adminNotes: null, verifiedById: null,
  },
};

let tables: Record<Model, Row[]>;
let writes = 0;
let seq = 0;

const related = (model: Model, r: Row): Row => {
  if (model === "performanceFitment") {
    const listing = tables.product.find((p) => p.id === r.listingProductId);
    return { ...r, manufacturer: tables.motorcycleBrand.find((b) => b.id === r.manufacturerId), motorcycle: tables.motorcycle.find((m) => m.id === r.motorcycleId) ?? null, listingProduct: listing ? related("product", listing) : null, product: { images: tables.productImage.filter((i) => i.productId === r.productId && i.permission === "UPLOADED") } };
  }
  if (model === "product") {
    const of = (m: Model) => tables[m].filter((x) => x.productId === r.id);
    return { ...r, images: of("productImage"), variants: of("productVariant"), compatibility: of("compatibility"), powertronicListing: tables.performanceFitment.find((f) => f.listingProductId === r.id) ?? null };
  }
  if (model === "productImage") return { ...r, product: tables.product.find((p) => p.id === r.productId) };
  return { ...r };
};

function matches(row: Record<string, unknown>, where: Where = {}): boolean {
  return Object.entries(where).every(([k, want]) => {
    if (want === undefined) return true;
    if (k === "OR") return (want as Where[]).some((w) => matches(row, w));
    if (k === "NOT") return !matches(row, want as Where);
    const have = row[k];
    if (want === null || typeof want !== "object") return have === want;
    const w = want as Record<string, unknown>;
    if ("in" in w) return (w.in as unknown[]).includes(have);
    if ("startsWith" in w) return String(have).startsWith(String(w.startsWith));
    if ("equals" in w) return String(have).toLowerCase() === String(w.equals).toLowerCase();
    return !!have && matches(have as Record<string, unknown>, ("is" in w ? w.is : w) as Where);
  });
}

function table(model: Model) {
  const find = (a: Args = {}) => tables[model].map((r) => related(model, r)).filter((r) => matches(r, a.where));
  const insert = (data: unknown): Row => {
    writes++;
    const row = { id: `${model}-${++seq}`, ...DEFAULTS[model], ...(data as object) } as Row;
    tables[model].push(row);
    return related(model, row);
  };
  const patch = (a: Args): number => {
    const ids = new Set(find(a).map((r) => r.id));
    for (const r of tables[model]) if (ids.has(r.id)) Object.assign(r, a.data);
    if (ids.size) writes++;
    return ids.size;
  };
  return {
    findMany: async (a?: Args) => structuredClone(find(a)),
    findFirst: async (a?: Args) => structuredClone(find(a)[0] ?? null),
    findUnique: async (a?: Args) => structuredClone(find(a)[0] ?? null),
    create: async (a: Args) => insert(a.data),
    createMany: async (a: Args) => ({ count: (a.data as unknown[]).map(insert).length }),
    update: async (a: Args) => {
      if (patch(a) !== 1) throw new Error(`${model}.update matched no row`);
      return find({ where: { id: (a.where as { id: string }).id } })[0];
    },
    updateMany: async (a: Args) => ({ count: patch(a) }),
    deleteMany: async (a: Args) => {
      const ids = new Set(find(a).map((r) => r.id));
      tables[model] = tables[model].filter((r) => !ids.has(r.id));
      if (ids.size) writes++;
      return { count: ids.size };
    },
  };
}
const db = h.db as unknown as PrismaClient;
Object.assign(h.db, Object.fromEntries(MODELS.map((m) => [m, table(m)])), { $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(h.db) });

// ───────────────────────── seed
const ADMIN: Actor = { id: "admin1", role: "ADMIN" };
const STAFF: Actor = { id: "staff1", role: "STAFF" };
const OFFICIAL = "https://powertronicecu.com/products/duke-390";
const rec = (ref: string, model: string, yearLabel: string, referenceMrp = 20000) => ({ ref, manufacturer: "KTM", manufacturerSlug: "ktm", model, variant: null, yearLabel, referenceMrp });
const dataset = (...records: ReturnType<typeof rec>[]): PowertronicDataset => ({ source: { ref: "2026 price list" }, records });
const DATA = dataset(rec("PT-001", "Duke 390", "2017–2019"), rec("PT-002", "RC 390", "2022–2024"));

beforeEach(() => {
  tables = Object.fromEntries(MODELS.map((m) => [m, [] as Row[]])) as Record<Model, Row[]>;
  const add = (m: Model, row: Row) => tables[m].push({ ...DEFAULTS[m], ...row });
  add("brand", { id: "brand", slug: POWERTRONIC.brandSlug, name: POWERTRONIC.brandName });
  add("category", { id: "cat", slug: POWERTRONIC.categorySlug, name: POWERTRONIC.categoryName });
  add("product", { id: "family", sku: POWERTRONIC.productSku, slug: POWERTRONIC.productSlug, name: "Race Dynamics PowerTRONIC ECU", description: "d", categoryId: "cat" });
  for (const a of POWERTRONIC.accessories) add("product", { id: a.sku, sku: a.sku, slug: a.slug, name: a.name, description: "d", categoryId: "cat" });
  add("motorcycleBrand", { id: "ktm", slug: "ktm", name: "KTM" });
  add("motorcycle", { id: "duke", slug: "ktm-390-duke", model: "390 Duke", brandId: "ktm", isActive: true });
  for (const gen of ["V3", "V4"]) add("productImage", { id: `img-${gen}`, productId: "family", url: `/uploads/${gen}.jpg`, alt: gen, permission: "UPLOADED", ecuGeneration: gen });
  add("productImage", { id: "img-pending", productId: "family", url: "/uploads/pending.jpg", alt: "", permission: "AWAITING_PERMISSION", ecuGeneration: "V3" });
  writes = 0;
});

const fitment = (ref: string) => tables.performanceFitment.find((f) => f.ref === ref)!;
const listing = (ref: string) => tables.product.find((p) => p.id === fitment(ref).listingProductId)!;
const formOf = (f: Row, over: Partial<FitmentInput> = {}): FitmentInput => ({
  ...EMPTY_FITMENT, manufacturerId: f.manufacturerId as string, modelName: f.modelName as string, yearLabel: f.yearLabel as string, referenceMrp: f.referenceMrp as number, status: f.status as FitmentInput["status"],
  sourceType: f.sourceType as FitmentInput["sourceType"], sourceRef: (f.sourceRef as string) ?? "", sourceUrl: (f.sourceUrl as string) ?? "", motorcycleId: (f.motorcycleId as string) ?? "", isActive: f.isActive as boolean, ...over,
});

/** Imports, syncs and gives PT-001 an officially verified generation, an approved price and a published listing. */
async function publishedListing(generationStatus = "V4_VERIFIED", data = DATA) {
  await importDataset(db, data);
  await syncPowertronicListings(db);
  Object.assign(fitment("PT-001"), { status: "OFFICIALLY_VERIFIED", sourceType: "OFFICIAL_WEBSITE", sourceUrl: OFFICIAL, generationStatus, generationSourceUrls: [OFFICIAL] });
  await syncPowertronicListings(db); // refreshes the name/tags for the verified generation
  await setListingPrice(db, fitment("PT-001").id, { price: 25000, approve: true, note: "" }, ADMIN);
  const r = await setListingPublished(db, fitment("PT-001").id, { publish: true, note: "" }, STAFF);
  expect(r).toEqual({ ok: true, changed: true });
}

describe("dataset import", () => {
  it("creates unverified records, and a second run changes nothing", async () => {
    await expect(importDataset(db, DATA)).resolves.toMatchObject({ created: 2, failed: [] });
    expect(fitment("PT-001")).toMatchObject({ status: "NEEDS_VERIFICATION", years: [2017, 2018, 2019], referenceMrp: 20000, listingProductId: null });
    const before = structuredClone(tables.performanceFitment);
    await expect(importDataset(db, DATA)).resolves.toMatchObject({ created: 0, updated: 0, unchanged: 2 });
    expect(tables.performanceFitment).toEqual(before);
    expect(tables.motorcycleBrand).toHaveLength(1);
  });

  it("a dry run reports the same numbers and writes nothing", async () => {
    await expect(importDataset(db, DATA, { dryRun: true })).resolves.toMatchObject({ created: 2, batchId: null });
    expect(writes).toBe(0);
  });

  it("refreshes source fields on untouched rows but leaves admin-edited rows alone", async () => {
    await importDataset(db, DATA);
    await saveFitment(db, fitment("PT-001").id, formOf(fitment("PT-001"), { adminNotes: "Checked by phone", referenceMrp: 21000 }), STAFF);
    const next = dataset(rec("PT-001", "Duke 390", "2017–2019", 30000), rec("PT-002", "RC 390", "2022–2024", 30000));
    await expect(importDataset(db, next)).resolves.toMatchObject({ updated: 1, skippedEdited: 1, created: 0 });
    expect(fitment("PT-001")).toMatchObject({ referenceMrp: 21000, adminNotes: "Checked by phone" });
    expect(fitment("PT-002")).toMatchObject({ referenceMrp: 30000 });
  });

  it("reports unreadable and repeated records without stopping the rest", async () => {
    const r = await importDataset(db, dataset(rec("PT-001", "Duke 390", "2017-2019"), rec("PT-009", "DUKE 390", "2017–2019"), rec("PT-010", "Adventure 390", "20x7")));
    expect(r.created).toBe(1);
    expect(r.failed.map((f) => f.ref)).toEqual(["PT-009", "PT-010"]);
  });

  // BUG (powertronic-import.ts:445-461): rows are matched by dedupeKey only, and an admin correction changes that key.
  it.fails("BUG: a re-import does not re-create a record whose years an admin corrected", async () => {
    await importDataset(db, DATA);
    await saveFitment(db, fitment("PT-001").id, formOf(fitment("PT-001"), { yearLabel: "2017–2020" }), STAFF);
    await importDataset(db, DATA);
    expect(tables.performanceFitment.filter((f) => f.ref === "PT-001")).toHaveLength(1);
  });

  // BUG (motorcycles.ts:18-28): the brand slug can be edited although every dedupeKey contains it.
  it.fails("BUG: a re-import does not duplicate records after the manufacturer slug is edited", async () => {
    await importDataset(db, DATA);
    tables.motorcycleBrand[0].slug = "ktm-india";
    await importDataset(db, DATA);
    expect(tables.performanceFitment).toHaveLength(2);
  });
});

describe("listing sync", () => {
  it("creates one draft, unpriced, unapproved listing per record, and is idempotent", async () => {
    await importDataset(db, DATA);
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ created: 2, errors: [] });
    expect(listing("PT-001")).toMatchObject({ sku: "RD-PT-ECU-001", status: "DRAFT", price: 0, priceApproved: false, stock: 0, sourcePrice: 20000, categoryId: "cat" });
    const before = structuredClone(tables.product);
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ created: 0, updated: 0, unchanged: 2, errors: [] });
    expect(tables.product).toEqual(before);
  });

  it("never changes price, approval, status or text of a listing an admin has priced", async () => {
    await publishedListing();
    Object.assign(listing("PT-001"), { description: "Our own text" });
    const before = structuredClone(listing("PT-001"));
    await importDataset(db, dataset(rec("PT-001", "Duke 390", "2017–2019", 99999), DATA.records[1] as ReturnType<typeof rec>));
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ skippedEdited: 1 });
    expect(listing("PT-001")).toEqual(before);
  });

  it("refuses to take over an unrelated product that uses the listing SKU", async () => {
    tables.product.push({ ...DEFAULTS.product, id: "other", sku: "RD-PT-ECU-001", slug: "other", name: "Other", sourceName: null });
    await importDataset(db, DATA);
    const r = await syncPowertronicListings(db);
    expect(r).toMatchObject({ created: 1 });
    expect(r.errors.map((e) => e.ref)).toEqual(["PT-001"]);
  });

  it("mirrors the linked motorcycle as an unverified fitment, and removes it when the link goes", async () => {
    await importDataset(db, DATA, { links: [{ ref: "PT-001", motorcycleSlug: "ktm-390-duke", reason: "" }] });
    await syncPowertronicListings(db);
    expect(tables.compatibility).toEqual([expect.objectContaining({ motorcycleId: "duke", verified: false, source: "IMPORTED", yearFrom: 2017, yearTo: 2019 })]);
    fitment("PT-001").motorcycleId = null;
    await syncPowertronicListings(db);
    expect(tables.compatibility).toEqual([]);
  });

  // BUG (powertronic-listings.ts:262-283): only the first and last year are stored, so the gap years count as covered.
  it.fails("BUG: a listing for 2016–2021 & 2023 is not offered for a 2022 bike", async () => {
    await importDataset(db, dataset(rec("PT-001", "Duke 390", "2016–2021 & 2023")), { links: [{ ref: "PT-001", motorcycleSlug: "ktm-390-duke", reason: "" }] });
    await syncPowertronicListings(db);
    expect(fitment("PT-001").years).not.toContain(2022);
    // same test as fitmentWhere() in services/catalog.ts
    expect(tables.compatibility.some((c) => (c.yearFrom as number) <= 2022 && (c.yearTo as number) >= 2022)).toBe(false);
  });

  // BUG (powertronic-listings.ts:416-419): pricing or publishing freezes the whole listing, generation name included.
  it.fails("BUG: correcting V4 to V3 also corrects the name of a priced listing", async () => {
    await publishedListing("V4_VERIFIED");
    expect(listing("PT-001").name).toContain("PowerTRONIC V4 ECU");
    const input: GenerationInput = { generationStatus: "V3_VERIFIED", sourceUrls: [OFFICIAL], notes: "", officialProductUrl: "", changeNote: "" };
    await saveGeneration(db, fitment("PT-001").id, input, STAFF);
    await syncPowertronicListings(db);
    expect(listing("PT-001").name).not.toContain("V4");
  });
});

describe("publish gate", () => {
  it("publishes a verified, priced, photographed listing and refuses the rest with reasons", async () => {
    await publishedListing();
    expect(listing("PT-001").status).toBe("PUBLISHED");
    const r = await setListingPublished(db, fitment("PT-002").id, { publish: true, note: "" }, ADMIN);
    expect(r).toMatchObject({ ok: false });
    expect((r as { reasons: string[] }).reasons).toEqual(expect.arrayContaining(["Fitment is not officially verified or confirmed by the manufacturer", "ECU generation (V3 / V4) is not verified", "Onespot price is not approved"]));
    expect(listing("PT-002").status).toBe("DRAFT");
  });

  it("refuses a possible duplicate", async () => {
    await importDataset(db, dataset(rec("PT-001", "Duke 390", "2017–2019"), rec("PT-002", "Duke 390", "2019–2020")));
    await syncPowertronicListings(db);
    Object.assign(fitment("PT-001"), { status: "OFFICIALLY_VERIFIED", generationStatus: "V4_VERIFIED" });
    await setListingPrice(db, fitment("PT-001").id, { price: 25000, approve: true, note: "" }, ADMIN);
    await expect(setListingPublished(db, fitment("PT-001").id, { publish: true, note: "" }, ADMIN)).resolves.toMatchObject({ ok: false, error: expect.stringContaining("possible duplicate") });
  });

  it("lets only an admin set the price, and a changed price loses its approval", async () => {
    await publishedListing();
    const id = fitment("PT-001").id;
    await expect(setListingPrice(db, id, { price: 1, approve: true, note: "" }, STAFF)).resolves.toMatchObject({ ok: false });
    expect(listing("PT-001").price).toBe(25000);
    await expect(setListingPrice(db, id, { price: 26000, approve: false, note: "" }, ADMIN)).resolves.toMatchObject({ ok: true, autoUnpublished: [{ id }] });
    expect(listing("PT-001")).toMatchObject({ price: 26000, priceApproved: false, status: "DRAFT" });
  });

  it("takes a listing off sale when its record is edited out of compliance", async () => {
    await publishedListing();
    const r = await saveFitment(db, fitment("PT-001").id, formOf(fitment("PT-001"), { status: "DISCONTINUED" }), STAFF);
    expect(r).toMatchObject({ ok: true, autoUnpublished: [{ id: fitment("PT-001").id }] });
    expect(listing("PT-001").status).toBe("DRAFT");
  });

  // BUG (powertronic-import.ts:1163-1181): the CSV path never runs enforcePublishRules.
  it.fails.each(["status,DISCONTINUED", "active,no"])("BUG: a CSV import of %s takes the listing off sale", async (cell) => {
    await publishedListing();
    const [column, value] = cell.split(",");
    const r = await importFitmentCsv(db, `id,${column}\n${fitment("PT-001").id},${value}\n`, ADMIN.id);
    expect(r).toMatchObject({ updated: 1, failed: [] });
    expect(listing("PT-001").status).toBe("DRAFT");
  });

  // BUG (catalogue/publish.ts:7-49): Products > Publish checks only price, photo, description and category.
  it.fails("BUG: the generic Publish action applies the fitment and generation checks too", async () => {
    await importDataset(db, DATA);
    await syncPowertronicListings(db);
    Object.assign(listing("PT-001"), { price: 25000, priceApproved: true });
    tables.productImage.push({ id: "own", productId: listing("PT-001").id, url: "/uploads/own.jpg", alt: "", permission: "UPLOADED" });
    const r = await publishProducts(db, [listing("PT-001").id], STAFF.id); // record is still NEEDS_VERIFICATION
    expect(r.published).toBe(0);
  });

  // BUG (pricing.ts:226-270): Product.sourcePrice of a listing is the reference MRP, documented as never the selling price.
  it.fails("BUG: bulk 'approve source price' does not turn the reference MRP into the selling price", async () => {
    await importDataset(db, DATA);
    await syncPowertronicListings(db);
    await approveSourcePrices([listing("PT-001").id], ADMIN.id, db);
    expect(listing("PT-001")).toMatchObject({ price: 0, priceApproved: false });
  });
});

describe("storefront view of PowerTRONIC", () => {
  it("shows only photos of the verified generation, and never one awaiting permission", async () => {
    await publishedListing("V3_VERIFIED");
    const d = await getPowertronicListingDetail(listing("PT-001").id);
    expect(d).toMatchObject({ gallerySource: "family", record: { generation: "V3" } });
    expect(d?.gallery.map((i) => i.url)).toEqual(["/uploads/V3.jpg"]);
  });

  it("gives an unpublished listing no link and no price, and an unverified record no generation", async () => {
    await publishedListing();
    Object.assign(listing("PT-002"), { price: 30000, priceApproved: true });
    const records = (await getPowertronicCatalog()).manufacturers.flatMap((m) => m.models.flatMap((x) => x.records));
    const byModel = Object.fromEntries(records.map((r) => [r.modelName, r]));
    expect(byModel["Duke 390"]).toMatchObject({ price: 25000, generation: "V4", view: { confirmed: true } });
    expect(byModel["Duke 390"].listing.href).toMatch(/^\/products\/powertronic-ecu-/);
    expect(byModel["RC 390"]).toMatchObject({ price: null, generation: null, listing: { href: null, image: null }, view: { confirmed: false } });
  });

  it("matches a bike by exact model year, gaps excluded, and hides inactive records", async () => {
    await importDataset(db, dataset(rec("PT-001", "Duke 390", "2016–2021 & 2023")), { links: [{ ref: "PT-001", motorcycleSlug: "ktm-390-duke", reason: "" }] });
    const hits = async (year: number) => (await getFitmentsForMotorcycle("ktm-390-duke", year)).length;
    expect([await hits(2016), await hits(2021), await hits(2022), await hits(2023), await hits(2024)]).toEqual([1, 1, 0, 1, 0]);
    fitment("PT-001").isActive = false;
    expect(await hits(2016)).toBe(0);
  });

  it("ignores records that belong to another product family", async () => {
    await importDataset(db, DATA);
    const foreign = { ...fitment("PT-001"), id: "fuelx-1", productId: "fuelx-family", modelName: "FuelX only", ref: "FX-001" };
    tables.performanceFitment.push(foreign);
    const names = (await getPowertronicCatalog()).manufacturers.flatMap((m) => m.models.map((x) => x.name));
    expect(names).toEqual(["Duke 390", "RC 390"]);
    await importDataset(db, DATA);
    await syncPowertronicListings(db);
    expect(tables.performanceFitment.find((f) => f.id === "fuelx-1")).toEqual(foreign);
  });
});
