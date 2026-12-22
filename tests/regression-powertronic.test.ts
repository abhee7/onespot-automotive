// Regression net for the PowerTRONIC family: dataset import, listing sync, publish gate, pricing rights, evidence and
// V3/V4 separation, run against a small in-memory Prisma stand-in (no database, no network).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: h.db }));

import type { PrismaClient } from "@/generated/prisma/client";
import { ECU_CATEGORY, LINES } from "@/lib/ecu/families";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { archiveProducts, canPublishProduct, publishProducts, unpublishProducts } from "@/services/admin/catalogue/publish";
import { applySourcePriceAsStart, approveSourcePrices, setOnespotPrice } from "@/services/admin/pricing";
import { saveFitment, saveGeneration, setListingApproval, setListingPrice, setListingPublished, type Actor } from "@/services/admin/powertronic";
import { backfillPowertronicEvidence } from "@/services/admin/powertronic-evidence";
import { enforcePublishRules } from "@/services/admin/powertronic-gate";
import { applyOfficialVerification, importDataset, importFitmentCsv, type PowertronicDataset } from "@/services/admin/powertronic-import";
import { applyPowertronicMatching, buildListingDescriptions, buildListingName, buildListingSku, buildListingSpecs, buildListingTags, syncPowertronicListings } from "@/services/admin/powertronic-listings";
import { getFitmentsForMotorcycle, getPowertronicCatalog, getPowertronicListingDetail } from "@/services/powertronic";
import { EMPTY_FITMENT, type FitmentInput, type GenerationInput } from "@/validations/powertronic";

// ───────────────────────── in-memory Prisma stand-in: only the filters these services use
type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;
type Args = { where?: Where; data?: unknown };
const MODELS = ["product", "productImage", "productVariant", "brand", "category", "motorcycleBrand", "motorcycle", "performanceFitment", "performanceFitmentChange", "compatibility", "importBatch", "importLog", "priceChangeLog", "sourceProduct", "fitmentEvidence"] as const;
type Model = (typeof MODELS)[number];

const DEFAULTS: Partial<Record<Model, object>> = {
  product: { onespotEditedAt: null, sourcePrice: null, sourceCompareAtPrice: null, compareAtPrice: null, publishedAt: null, isActive: true, status: "DRAFT", priceApproved: false, price: 0, tags: [], specs: [] },
  category: { parentId: null, isActive: false, tagline: null, description: null },
  performanceFitment: {
    productLine: "POWERTRONIC", sourceRecordId: null, generationCheckedAt: null, pdfManufacturerText: null, pdfModelText: null, pdfYearText: null, isActive: true,
    onespotEditedAt: null, listingProductId: null, motorcycleId: null, generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", generationSourceUrls: [], generationNotes: null, officialProductUrl: null,
    mrpVerification: "PDF_ONLY", mrpConfirmedAt: null, officialMrp: null, discrepancyNotes: null, pdfFile: null, pdfPage: null, priceExtractedAt: null, sourceUrl: null, lastVerifiedAt: null, adminNotes: null, verifiedById: null,
  },
};

let tables: Record<Model, Row[]>;
let writes = 0;
let seq = 0;
let clock = Date.UTC(2026, 0, 1);
const tick = () => new Date((clock += 1000));

const related = (model: Model, r: Row): Row => {
  if (model === "performanceFitment") {
    const listing = tables.product.find((p) => p.id === r.listingProductId);
    return { ...r, manufacturer: tables.motorcycleBrand.find((b) => b.id === r.manufacturerId), motorcycle: tables.motorcycle.find((m) => m.id === r.motorcycleId) ?? null, listingProduct: listing ? related("product", listing) : null, evidence: tables.fitmentEvidence.filter((e) => e.fitmentId === r.id), product: { images: tables.productImage.filter((i) => i.productId === r.productId && i.permission === "UPLOADED") } };
  }
  if (model === "product") {
    const of = (m: Model) => tables[m].filter((x) => x.productId === r.id);
    return { ...r, images: of("productImage"), variants: of("productVariant"), compatibility: of("compatibility"), powertronicListing: tables.performanceFitment.find((f) => f.listingProductId === r.id) ?? null };
  }
  if (model === "category") return { ...r, _count: { children: tables.category.filter((c) => c.parentId === r.id).length } };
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
    if (want instanceof Date) return have instanceof Date && have.getTime() === want.getTime();
    const w = want as Record<string, unknown>;
    if ("not" in w) return have !== w.not;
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
    const row = { id: `${model}-${++seq}`, updatedAt: tick(), ...DEFAULTS[model], ...(data as object) } as Row;
    tables[model].push(row);
    return related(model, row);
  };
  const patch = (a: Args): number => {
    const ids = new Set(find(a).map((r) => r.id));
    for (const r of tables[model]) if (ids.has(r.id)) Object.assign(r, { updatedAt: tick() }, a.data);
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
Object.assign(h.db, Object.fromEntries(MODELS.map((m) => [m, table(m)])), { $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(h.db), $queryRaw: async () => [] });

// ───────────────────────── seed
const ADMIN: Actor = { id: "admin1", role: "ADMIN" };
const STAFF: Actor = { id: "staff1", role: "STAFF" };
const OFFICIAL = "https://powertronicecu.com/products/duke-390";
const rec = (ref: string, model: string, yearLabel: string, referenceMrp = 20000) => ({ ref, manufacturer: "KTM", manufacturerSlug: "ktm", model, variant: null, yearLabel, referenceMrp });
const dataset = (...records: ReturnType<typeof rec>[]): PowertronicDataset => ({ source: { ref: "2026 price list" }, records });
const DATA = dataset(rec("PT-001", "Duke 390", "2017–2019"), rec("PT-002", "RC 390", "2022–2024"));

beforeEach(() => {
  tables = Object.fromEntries(MODELS.map((m) => [m, [] as Row[]])) as Record<Model, Row[]>;
  const add = (m: Model, row: Row) => tables[m].push({ updatedAt: tick(), ...DEFAULTS[m], ...row });
  add("brand", { id: "brand", slug: POWERTRONIC.brandSlug, name: POWERTRONIC.brandName });
  add("category", { id: "parent", slug: ECU_CATEGORY.parentSlug, name: "Performance Accessories" });
  add("category", { id: "cat", parentId: "parent", slug: POWERTRONIC.categorySlug, name: POWERTRONIC.categoryName });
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

/** Runs `edit` once, at the moment the next import run starts writing (after it has read the database). */
function duringNextBatch(edit: () => void) {
  const batches = h.db.importBatch as { create: (a: Args) => Promise<Row> };
  const create = batches.create;
  batches.create = async (a) => {
    batches.create = create;
    edit();
    return create(a);
  };
}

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

  it("a re-import does not re-create a record whose years an admin corrected", async () => {
    await importDataset(db, DATA);
    await saveFitment(db, fitment("PT-001").id, formOf(fitment("PT-001"), { yearLabel: "2017–2020" }), STAFF);
    await expect(importDataset(db, DATA)).resolves.toMatchObject({ created: 0, skippedEdited: 1, unchanged: 1, failed: [] });
    expect(tables.performanceFitment.filter((f) => f.ref === "PT-001")).toHaveLength(1);
    expect(fitment("PT-001").yearLabel).toBe("2017–2020");
  });

  it("a re-import does not duplicate records after the manufacturer slug is edited", async () => {
    await importDataset(db, DATA);
    fitment("PT-002").ref = null; // and one record that can only be recognised by its bike
    tables.motorcycleBrand[0].slug = "ktm-india";
    await expect(importDataset(db, DATA)).resolves.toMatchObject({ created: 0, updated: 2, failed: [] });
    expect(tables.performanceFitment.map((f) => [f.ref, String(f.dedupeKey).split("|")[0]])).toEqual([["PT-001", "ktm-india"], ["PT-002", "ktm-india"]]);
    await expect(importDataset(db, DATA)).resolves.toMatchObject({ unchanged: 2 });
  });

  it("follows a correction in the source, but never turns a verified record into another bike or renumbers it", async () => {
    await importDataset(db, DATA);
    const corrected = dataset(rec("PT-001", "390 Duke", "2017–2019"), DATA.records[1] as ReturnType<typeof rec>);
    await expect(importDataset(db, corrected)).resolves.toMatchObject({ created: 0, updated: 1, failed: [] });
    expect(fitment("PT-001").modelName).toBe("390 Duke");
    fitment("PT-001").status = "OFFICIALLY_VERIFIED";
    await expect(importDataset(db, DATA)).resolves.toMatchObject({ created: 0, updated: 0, failed: [{ ref: "PT-001" }] });
    await expect(importDataset(db, dataset(rec("PT-077", "390 Duke", "2017–2019")))).resolves.toMatchObject({ created: 0, failed: [{ ref: "PT-077", error: expect.stringContaining("PT-001") }] });
    expect(tables.performanceFitment).toHaveLength(2);
  });

  it("does not overwrite a record an admin edits while the import is running", async () => {
    await importDataset(db, DATA);
    duringNextBatch(() => Object.assign(fitment("PT-001"), { referenceMrp: 1, onespotEditedAt: tick(), updatedAt: tick() }));
    const r = await importDataset(db, dataset(rec("PT-001", "Duke 390", "2017–2019", 30000), rec("PT-002", "RC 390", "2022–2024", 30000)));
    expect(r).toMatchObject({ updated: 1, failed: [{ ref: "PT-001", error: expect.stringContaining("while this import was running") }] });
    expect(fitment("PT-001").referenceMrp).toBe(1);
  });

  it("gives records added in the admin their own reference, so they can get a listing", async () => {
    await importDataset(db, DATA);
    for (const modelName of ["Adventure 390", "Duke 250"]) await saveFitment(db, null, { ...EMPTY_FITMENT, manufacturerId: "ktm", modelName, yearLabel: "2024" }, STAFF);
    expect(tables.performanceFitment.slice(2).map((f) => f.ref)).toEqual(["PT-9001", "PT-9002"]);
    const r = await importFitmentCsv(db, "manufacturer,model,year_label\nKTM,Duke 125,2024\n", ADMIN.id);
    expect(r).toMatchObject({ created: 1, failed: [] });
    expect(fitment("PT-9003").modelName).toBe("Duke 125");
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ created: 5, errors: [] });
    expect(listing("PT-9001")).toMatchObject({ sku: "RD-PT-ECU-9001", sourcePrice: null });
    expect(listing("PT-9001").description).not.toMatch(/price list|official PowerTRONIC store,/);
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

  it("a price or a publish change is not a content edit, and the sync never changes price, approval, status or copy", async () => {
    await publishedListing();
    expect(listing("PT-001").onespotEditedAt).toBeNull();
    await setOnespotPrice(listing("PT-001").id, { price: 26000, priceApproved: true }, ADMIN.id, db);
    expect(listing("PT-001").onespotEditedAt).toBeNull();
    const { price, priceApproved, status, description, slug, sku } = listing("PT-001");
    await importDataset(db, dataset(rec("PT-001", "Duke 390", "2017–2019", 99999), DATA.records[1] as ReturnType<typeof rec>));
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ updated: 1, skippedEdited: 0 });
    expect(listing("PT-001")).toMatchObject({ price, priceApproved, status, description, slug, sku, sourcePrice: 99999 });
    expect(status).toBe("PUBLISHED");
  });

  it("never touches a listing whose content an admin edited", async () => {
    await publishedListing();
    Object.assign(listing("PT-001"), { description: "Our own text", onespotEditedAt: tick() });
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

  it("a listing for 2016–2021 & 2023 is not offered for a 2022 bike", async () => {
    await importDataset(db, dataset(rec("PT-001", "Duke 390", "2016–2021 & 2023")), { links: [{ ref: "PT-001", motorcycleSlug: "ktm-390-duke", reason: "" }] });
    await syncPowertronicListings(db);
    expect(fitment("PT-001").years).not.toContain(2022);
    // the storefront uses `years` when it is set, and the range only when it is empty
    expect(tables.compatibility.map((c) => c.years)).toEqual([[2016, 2017, 2018, 2019, 2020, 2021, 2023]]);
    tables.compatibility[0].years = []; // a row written before the exact years existed is repaired
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ compatibilityUpdated: 1 });
    expect(tables.compatibility[0].years).toContain(2023);
  });

  it("correcting V4 to V3 also corrects the name of a priced listing, and it stays on sale", async () => {
    await publishedListing("V4_VERIFIED");
    expect(listing("PT-001").name).toContain("PowerTRONIC V4 ECU");
    const input: GenerationInput = { generationStatus: "V3_VERIFIED", sourceUrls: [OFFICIAL], notes: "", officialProductUrl: "", changeNote: "" };
    await expect(saveGeneration(db, fitment("PT-001").id, input, STAFF)).resolves.toMatchObject({ ok: true, autoUnpublished: [] });
    expect(listing("PT-001")).toMatchObject({ name: "PowerTRONIC V3 ECU for KTM Duke 390 (2017–2019)", status: "PUBLISHED", price: 25000 });
    expect(listing("PT-001").tags).toContain("powertronic-v3");
    expect(JSON.stringify(listing("PT-001"))).not.toMatch(/\bV4\b|-v4/);
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ updated: 0, errors: [] });
  });

  it("corrects a generated title even on a listing with edited content, but never a title an admin wrote", async () => {
    await publishedListing("V4_VERIFIED");
    Object.assign(listing("PT-001"), { description: "Our own text", tags: ["powertronic", "powertronic-v4", "sale"], onespotEditedAt: tick() });
    fitment("PT-001").generationStatus = "V3_VERIFIED";
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ updated: 1, skippedEdited: 0 });
    expect(listing("PT-001")).toMatchObject({ name: "PowerTRONIC V3 ECU for KTM Duke 390 (2017–2019)", description: "Our own text", tags: ["powertronic", "sale", "powertronic-v3"] });

    Object.assign(listing("PT-001"), { name: "Race Dynamics V4 for Duke 390" });
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ updated: 0, skippedEdited: 1 });
    const off = await enforcePublishRules(db as never, [fitment("PT-001").id], { userId: null, note: "test" });
    expect(off).toMatchObject([{ reason: expect.stringContaining("The title says V4") }]);
    expect(listing("PT-001")).toMatchObject({ name: "Race Dynamics V4 for Duke 390", status: "DRAFT" });
    await expect(setListingPublished(db, fitment("PT-001").id, { publish: true, note: "" }, ADMIN)).resolves.toMatchObject({ ok: false });
  });

  it("leaves a listing alone when an admin renames it while the sync is running", async () => {
    await importDataset(db, DATA);
    await syncPowertronicListings(db);
    fitment("PT-001").generationStatus = "V4_VERIFIED";
    duringNextBatch(() => Object.assign(listing("PT-001"), { name: "Ours", onespotEditedAt: tick() }));
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ updated: 0, errors: [{ ref: "PT-001" }] });
    expect(listing("PT-001").name).toBe("Ours");
  });

  it("keeps a listing of a bike known only from the official store, with the store price and no price-list claim", async () => {
    await importDataset(db, DATA);
    const bike = { ref: "PT-1001", modelName: "Duke 250", variant: null, yearLabel: "2024", generationStatus: "V4_VERIFIED", referenceMrp: null, officialMrp: 23499, sourceType: "OFFICIAL_WEBSITE" };
    const input = { ...bike, manufacturerName: "KTM", manufacturerSlug: "ktm" };
    // what an importer writes with the exported builders
    const product = { name: buildListingName(input), sku: buildListingSku(bike.ref), slug: "powertronic-ecu-ktm-duke-250-2024", specs: buildListingSpecs(input), tags: buildListingTags(input), ...buildListingDescriptions(input), sourcePrice: 23499, sourceCurrency: "INR", sourceName: "any" };
    tables.product.push({ ...DEFAULTS.product, id: "store", ...product } as Row);
    tables.performanceFitment.push({ ...DEFAULTS.performanceFitment, id: "fit-store", ...bike, years: [2024], yearFrom: 2024, yearTo: 2024, productId: "family", manufacturerId: "ktm", status: "OFFICIALLY_VERIFIED", listingProductId: "store" } as Row);
    const before = structuredClone(listing("PT-1001"));
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ created: 2, updated: 0, unchanged: 1, errors: [] });
    await expect(importDataset(db, DATA)).resolves.toMatchObject({ created: 0, unchanged: 2 });
    expect(listing("PT-1001")).toEqual(before);
    expect(JSON.stringify(before)).not.toMatch(/price list|MRP/);
    expect(before.description).toContain("as listed on the official PowerTRONIC store");

    // the same record without a listing yet
    Object.assign(fitment("PT-1001"), { listingProductId: null });
    tables.product = tables.product.filter((p) => p.id !== "store");
    await expect(syncPowertronicListings(db)).resolves.toMatchObject({ created: 1, errors: [] });
    expect(listing("PT-1001")).toMatchObject({ ...product, sourceName: "Race Dynamics (powertronicecu.com)", status: "DRAFT", price: 0 });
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

  it("treats a FuelX record as not found: this service may only change PowerTRONIC records", async () => {
    await publishedListing();
    const id = fitment("PT-001").id;
    fitment("PT-001").productLine = "FUELX_LITE";
    const before = writes;
    const gone = { ok: false, error: expect.stringMatching(/not found/i) };
    await expect(setListingPrice(db, id, { price: 1, approve: true, note: "" }, ADMIN)).resolves.toMatchObject(gone);
    await expect(setListingApproval(db, id, { approved: false, note: "" }, ADMIN)).resolves.toMatchObject(gone);
    await expect(setListingPublished(db, id, { publish: false, note: "" }, STAFF)).resolves.toMatchObject(gone);
    await expect(saveGeneration(db, id, { generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", sourceUrls: [], notes: "", officialProductUrl: "", changeNote: "" } as never, STAFF)).resolves.toMatchObject(gone);
    expect(writes).toBe(before);
  });

  it("takes a listing off sale when its record is edited out of compliance", async () => {
    await publishedListing();
    const r = await saveFitment(db, fitment("PT-001").id, formOf(fitment("PT-001"), { status: "DISCONTINUED" }), STAFF);
    expect(r).toMatchObject({ ok: true, autoUnpublished: [{ id: fitment("PT-001").id }] });
    expect(listing("PT-001").status).toBe("DRAFT");
  });

  it.each(["status,DISCONTINUED", "active,no"])("a CSV import of %s takes the listing off sale", async (cell) => {
    await publishedListing();
    const [column, value] = cell.split(",");
    const r = await importFitmentCsv(db, `id,${column}\n${fitment("PT-001").id},${value}\n`, ADMIN.id);
    expect(r).toMatchObject({ updated: 1, failed: [] });
    expect(listing("PT-001").status).toBe("DRAFT");
  });

  it("the generic Publish action applies the fitment and generation checks too", async () => {
    await importDataset(db, DATA);
    await syncPowertronicListings(db);
    Object.assign(listing("PT-001"), { price: 25000, priceApproved: true });
    tables.productImage.push({ id: "own", productId: listing("PT-001").id, url: "/uploads/own.jpg", alt: "", permission: "UPLOADED" });
    const r = await publishProducts(db, [listing("PT-001").id], STAFF.id); // record is still NEEDS_VERIFICATION
    expect(r.published).toBe(0);
    expect(r.blocked[0].missing).toEqual(expect.arrayContaining(["Fitment is not officially verified or confirmed by the manufacturer", "ECU generation (V3 / V4) is not verified"]));
  });

  it("the generic Publish action never publishes a hidden family product", async () => {
    Object.assign(tables.product.find((p) => p.id === "family")!, { price: 1, priceApproved: true });
    await expect(canPublishProduct(db, "family")).resolves.toMatchObject({ ok: false, missing: [expect.stringContaining("hidden product")] });
    await expect(publishProducts(db, ["family"], ADMIN.id)).resolves.toMatchObject({ published: 0 });
  });

  it("keeps the staged catalogue record and the history in step, whichever screen changes the status", async () => {
    await importDataset(db, DATA);
    await syncPowertronicListings(db);
    const id = listing("PT-001").id;
    tables.sourceProduct.push({ id: "staged", productId: id, status: "IMPORTED" });
    await publishedListing();
    const staged = () => tables.sourceProduct[0].status;
    expect(staged()).toBe("PUBLISHED");
    await unpublishProducts(db, [id], STAFF.id);
    expect([listing("PT-001").status, staged()]).toEqual(["DRAFT", "IMPORTED"]);
    await expect(publishProducts(db, [id], STAFF.id)).resolves.toMatchObject({ published: 1, blocked: [] });
    expect(staged()).toBe("PUBLISHED");
    await saveFitment(db, fitment("PT-001").id, formOf(fitment("PT-001"), { isActive: false }), STAFF);
    expect([listing("PT-001").status, staged()]).toEqual(["DRAFT", "IMPORTED"]);
    await archiveProducts(db, [id], STAFF.id);
    expect(tables.performanceFitmentChange.filter((c) => c.field === "listingStatus").map((c) => c.newValue)).toEqual(["PUBLISHED", "DRAFT", "PUBLISHED", "DRAFT", "ARCHIVED"]);
  });

  it("checks a FuelX listing by the same rules, without the V3 / V4 one and only against its own family", async () => {
    await publishedListing();
    const line = LINES.FUELX_LITE;
    tables.product.push({ ...DEFAULTS.product, id: "fuelx", sku: line.familySku, slug: line.familySlug } as Row, { ...DEFAULTS.product, id: "fx", name: "FuelX Lite for KTM Duke 390 (2017–2019)", sku: "RD-FXL-1", description: "d", categoryId: "cat", price: 9000, priceApproved: true } as Row);
    tables.performanceFitment.push({ ...DEFAULTS.performanceFitment, ...fitment("PT-001"), id: "fx-fit", ref: "FXL-1", productLine: "FUELX_LITE", productId: "fuelx", generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", listingProductId: "fx" } as Row);
    await expect(canPublishProduct(db, "fx")).resolves.toEqual({ ok: false, missing: ["At least one image uploaded to Onespot storage"] });
    tables.productImage.push({ id: "fx-img", productId: "fx", url: "/uploads/fx.jpg", alt: "", permission: "UPLOADED" });
    await expect(publishProducts(db, ["fx"], STAFF.id)).resolves.toMatchObject({ published: 1 });
    // both lines in one call: each is compared with its own family
    tables.performanceFitment.push({ ...fitment("FXL-1"), id: "fx-dup", ref: "FXL-2", listingProductId: null } as Row);
    const off = await enforcePublishRules(db as never, [fitment("PT-001").id, "fx-fit"], { userId: null, note: "test" });
    expect(off.map((x) => x.id)).toEqual(["fx-fit"]);
  });

  it.each([
    ["an official check", () => applyOfficialVerification(db, { checkedAt: "2026-12-15", matches: [{ manufacturer: "KTM", model: "Duke 390", yearLabel: "2017–2019", result: "contradicted", note: "Discontinued" }] })],
    ["the matching file", () => applyPowertronicMatching(db, { checkedAt: "2026-12-15T00:00:00Z", rows: [{ ref: "PT-001", generationStatus: "NOT_FOUND_ON_OFFICIAL_SITE" }] })],
  ])("%s that contradicts a listing takes it off sale", async (_, run) => {
    await publishedListing();
    await expect(run()).resolves.toMatchObject({ updated: 1, autoUnpublished: [{ id: fitment("PT-001").id }] });
    expect(listing("PT-001").status).toBe("DRAFT");
    expect(tables.performanceFitmentChange.at(-1)).toMatchObject({ field: "listingStatus", newValue: "DRAFT", note: expect.stringContaining("Auto-unpublished") });
  });

  it("refuses CSV rows that are older than the database, unless told to overwrite", async () => {
    await publishedListing();
    const row = (name: string, value: string, at: unknown) => `id,${name},updated_at\n${fitment("PT-001").id},${value},${(at as Date).toISOString()}\n`;
    const exportedAt = new Date(Math.max(...[fitment("PT-001").updatedAt, listing("PT-001").updatedAt].map(Number)));
    fitment("PT-001").updatedAt = tick(); // edited after the export
    await expect(importFitmentCsv(db, row("admin_notes", "old", exportedAt), ADMIN.id)).resolves.toMatchObject({ updated: 0, failed: [{ error: expect.stringContaining("adminNotes") }] });
    await expect(importFitmentCsv(db, row("active", "yes", exportedAt), ADMIN.id)).resolves.toMatchObject({ unchanged: 1, failed: [] }); // nothing to overwrite
    await expect(importFitmentCsv(db, row("admin_notes", "old", exportedAt), ADMIN.id, { overwriteNewer: true })).resolves.toMatchObject({ updated: 1, failed: [] });
    await expect(importFitmentCsv(db, row("admin_notes", "new", fitment("PT-001").updatedAt), ADMIN.id)).resolves.toMatchObject({ updated: 1, warnings: [] });
    // a price set in the admin after the export is protected too
    const before = new Date(Number(listing("PT-001").updatedAt) + 1);
    await setListingPrice(db, fitment("PT-001").id, { price: 27000, approve: true, note: "" }, ADMIN);
    fitment("PT-001").updatedAt = before;
    await expect(importFitmentCsv(db, row("onespot_price_inr", "25000", before), ADMIN.id)).resolves.toMatchObject({ updated: 0, failed: [{ error: expect.stringContaining("onespotPrice") }] });
    expect(listing("PT-001").price).toBe(27000);
    await expect(importFitmentCsv(db, `id,admin_notes\n${fitment("PT-001").id},x\n`, ADMIN.id)).resolves.toMatchObject({ updated: 1, warnings: [expect.stringContaining("no updated_at")] });
  });

  it("a CSV import does not overwrite a record edited while it runs, and refuses a reference already in use", async () => {
    await importDataset(db, DATA);
    const csv = `id,ref,admin_notes\n${fitment("PT-001").id},PT-001,csv\n${fitment("PT-002").id},PT-001,csv\n`;
    duringNextBatch(() => Object.assign(fitment("PT-001"), { adminNotes: "admin", updatedAt: tick() }));
    const r = await importFitmentCsv(db, csv, ADMIN.id);
    expect(r.updated).toBe(0);
    expect(r.failed.map((f) => f.error)).toEqual([expect.stringContaining("already used"), expect.stringContaining("while this import was running")]);
    expect(fitment("PT-001").adminNotes).toBe("admin");
  });

  it("bulk 'approve source price' does not turn the reference MRP into the selling price", async () => {
    await importDataset(db, DATA);
    await syncPowertronicListings(db);
    await expect(approveSourcePrices([listing("PT-001").id], ADMIN.id, db)).resolves.toMatchObject({ approved: 0, skipped: [{ reason: expect.stringContaining("reference price") }] });
    await expect(applySourcePriceAsStart(listing("PT-001").id, ADMIN.id, db)).resolves.toMatchObject({ ok: false });
    expect(listing("PT-001")).toMatchObject({ price: 0, priceApproved: false });
  });
});

describe("evidence", () => {
  const MAP = { url: "https://powertronicecu.com/ktm-map/", quote: "Duke 390 (2017-2019)", generation: "V3", source: "V3 maps page", years: "2017-2019" };
  const KIT = { url: "https://powertronicecu.com/product/powertronic-ktm-duke-390/", quote: "KTM Duke 390", generation: "V4", source: "Official store product, category V4", years: null };
  const MANUAL = { ...MAP, url: "https://powertronicecu.com/wp-content/uploads/a.pdf", source: "Listed under \"POWERTRONIC V3 INSTALLATION MANUALS\"" };
  const research = (...rows: [string, object[]][]) => ({ generatedAt: "2026-12-08T10:00:00Z", rows: rows.map(([ref, evidence]) => ({ ref, evidence })) });

  it("returns a V3 record that rests on maps alone to unconfirmed, takes it off sale and is idempotent", async () => {
    await publishedListing("V3_VERIFIED");
    Object.assign(fitment("PT-001"), { pdfFile: "list.pdf", pdfPage: 2, pdfModelText: "DUKE 390", pdfYearText: "2017-2019" });
    const file = research(["PT-001", [MAP]]);
    await expect(backfillPowertronicEvidence(db, file, { dryRun: true })).resolves.toMatchObject({ evidenceCreated: 2, downgraded: ["PT-001"] });
    expect(tables.fitmentEvidence).toEqual([]);
    await expect(backfillPowertronicEvidence(db, file)).resolves.toMatchObject({ evidenceCreated: 2, downgraded: ["PT-001"], autoUnpublished: [{ id: fitment("PT-001").id }], errors: [] });
    expect(tables.fitmentEvidence.map((e) => [e.kind, e.generation, e.yearsText])).toEqual([["CALIBRATION_MAP", "V3", "2017-2019"], ["OWNER_PDF", null, "2017-2019"]]);
    expect(fitment("PT-001")).toMatchObject({ generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", generationNotes: expect.stringContaining("calibration map") });
    expect(listing("PT-001")).toMatchObject({ status: "DRAFT", name: "PowerTRONIC ECU for KTM Duke 390 (2017–2019)" });
    expect(tables.performanceFitmentChange.filter((c) => c.field === "generationStatus")).toHaveLength(1);
    const before = structuredClone(tables);
    await expect(backfillPowertronicEvidence(db, file)).resolves.toMatchObject({ evidenceCreated: 0, downgraded: [], noted: [], batchId: null });
    expect(tables).toEqual(before);
  });

  it("keeps V3 with a manual, V4 with a kit, and only notes a map-only V3 side of a two-version record", async () => {
    await importDataset(db, dataset(rec("PT-001", "Duke 390", "2017"), rec("PT-002", "RC 390", "2017"), rec("PT-003", "Duke 250", "2017"), rec("PT-004", "Duke 125", "2017")));
    const set = (ref: string, generationStatus: string) => Object.assign(fitment(ref), { generationStatus });
    set("PT-001", "V3_VERIFIED");
    set("PT-002", "V4_VERIFIED");
    set("PT-003", "MULTIPLE_VERSIONS");
    Object.assign(set("PT-004", "V3_VERIFIED"), { onespotEditedAt: tick() });
    const file = research(["PT-001", [MAP, MANUAL]], ["PT-002", [KIT, MAP]], ["PT-003", [KIT, MAP]], ["PT-004", [MAP]], ["PT-999", []]);
    await expect(backfillPowertronicEvidence(db, file)).resolves.toMatchObject({ downgraded: [], noted: ["PT-003"], attention: [], skippedEdited: ["PT-004"], unmatched: ["PT-999"] });
    expect(["PT-001", "PT-002", "PT-003", "PT-004"].map((r) => fitment(r).generationStatus)).toEqual(["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS", "V3_VERIFIED"]);
    await expect(backfillPowertronicEvidence(db, file)).resolves.toMatchObject({ evidenceCreated: 0, noted: [] });
  });

  it("re-applying the matching file neither restores a map-only V3 nor drops the evidence note", async () => {
    await importDataset(db, DATA);
    const file = { checkedAt: "2026-12-08T10:00:00Z", rows: [{ ref: "PT-001", generationStatus: "V3_VERIFIED", generationSourceUrls: [MAP.url], generationNotes: "Seen on the V3 map page" }] };
    Object.assign(fitment("PT-001"), { generationStatus: "V3_VERIFIED", generationSourceUrls: [MAP.url], generationNotes: "Seen on the V3 map page", generationCheckedAt: new Date(file.checkedAt) });
    await backfillPowertronicEvidence(db, research(["PT-001", [MAP]]));
    const before = structuredClone(fitment("PT-001"));
    await expect(applyPowertronicMatching(db, file)).resolves.toMatchObject({ updated: 0, unchanged: 1, heldBack: ["PT-001"] });
    expect(fitment("PT-001")).toEqual(before);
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
