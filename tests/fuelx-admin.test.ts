// Rules of Admin > ECU & Fuel Management: evidence, roles, the line check between FuelX and PowerTRONIC, and filters.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { matchNav } from "@/components/admin/nav-config";
import { changeFieldLabel } from "@/components/admin/powertronic/ui";
import { addEvidence, bulkFuelx, fuelxWhere, imageState, reviewDuplicate, setFuelxArchived, setFuelxPrice, setFuelxPublished, setFuelxStatus } from "@/services/admin/fuelx";
import { EMPTY_EVIDENCE, EMPTY_FUELX_RECORD, evidenceIssues, evidenceSchema, fuelxBulkSchema, fuelxRecordSchema, namedLine, parseFuelxFilters, type EvidenceData } from "@/validations/fuelx";

const ADMIN = { id: "admin", role: "ADMIN" } as const;
const STAFF = { id: "staff", role: "STAFF" } as const;
const FUELX_LINES = { in: ["FUELX_LITE", "FUELX_PRO", "FUELX_PRO_PLUS"] };
const litePage = { kind: "PRODUCT_PAGE", url: "https://powertronicecu.com/product/fuelx-lite-ktm-duke-390-2024/", title: "", quote: "KTM Duke 390 (2024)" } as const;
const paths = (e: Parameters<typeof evidenceIssues>[0], line: Parameters<typeof evidenceIssues>[1]) => evidenceIssues(e, line).map((i) => i.path);

describe("evidence rules", () => {
  it("accepts the right official page and refuses it for every other product", () => {
    expect(paths(litePage, "FUELX_LITE")).toEqual([]);
    for (const line of ["FUELX_PRO", "FUELX_PRO_PLUS", "POWERTRONIC"] as const) expect(paths(litePage, line)).toContain("url");
  });
  it("refuses an address that shows a weaker kind, another site or a homepage", () => {
    const map = "https://powertronicecu.com/maps/duke-390.cdat";
    expect(paths({ ...litePage, url: map }, "FUELX_LITE")).toContain("url");
    expect(paths({ ...litePage, kind: "CALIBRATION_MAP", url: map }, "FUELX_LITE")).toEqual([]);
    for (const url of ["https://example.com/product/fuelx-lite-x/", "https://powertronicecu.com/", "http://powertronicecu.com/product/fuelx-lite-x/", "javascript:alert(1)", ""])
      expect(paths({ ...litePage, url }, "FUELX_LITE"), url).toContain("url");
  });
  it("needs the words that name the motorcycle, and who confirmed it", () => {
    expect(paths({ ...litePage, quote: "" }, "FUELX_LITE")).toEqual(["quote"]);
    expect(paths({ kind: "MANUFACTURER_CONFIRMATION", url: "", title: "", quote: "yes" }, "FUELX_PRO")).toEqual(["quote"]);
  });
  it("refuses text that names another product", () => {
    expect(namedLine("FuelX Pro+ for Duke")).toBe("FUELX_PRO_PLUS");
    expect(namedLine("FuelX Pro for Duke")).toBe("FUELX_PRO");
    expect(namedLine("FuelX Lite and FuelX Pro")).toBeNull();
    expect(paths({ ...litePage, quote: "FuelX Pro+ KTM Duke 390" }, "FUELX_LITE")).toEqual(["quote"]);
  });
});

/** One record in a fake database; a where clause for another product line finds nothing, as in Postgres. */
function fakeDb(line: string, over: Record<string, unknown> = {}) {
  const writes: string[] = [];
  const record = { id: "f1", productLine: line, status: "NEEDS_VERIFICATION", isActive: true, evidence: [], manufacturer: { name: "KTM" }, modelName: "Duke", yearLabel: "2024", listingProduct: { id: "p1", sku: "S", price: 0, priceApproved: false, status: "DRAFT", isActive: true }, ...over };
  const matches = (w: { productLine?: string | { in: string[] } }) => (typeof w.productLine === "string" ? w.productLine === line : !!w.productLine?.in.includes(line));
  const write = (name: string) => async (a?: { data?: unknown }) => {
    writes.push(name);
    return a?.data ?? {};
  };
  const db = {
    performanceFitment: { findFirst: async ({ where }: { where: never }) => (matches(where) ? record : null), findMany: async ({ where }: { where: { AND?: never[] } & never }) => (matches(where) ? [record] : []), update: write("fitment") },
    performanceFitmentChange: { createMany: write("change") },
    fitmentEvidence: { create: write("evidence") },
    product: { update: write("product") },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db: db as never, writes };
}

describe("FuelX and PowerTRONIC records stay separate", () => {
  it("FuelX actions do not find a PowerTRONIC record", async () => {
    const { db, writes } = fakeDb("POWERTRONIC");
    const results = [
      await setFuelxStatus(db, "f1", { status: "DISCONTINUED", note: "" }, ADMIN),
      await setFuelxPrice(db, "f1", { price: 100, approve: true, note: "" }, ADMIN),
      await setFuelxPublished(db, "f1", { publish: true, note: "" }, ADMIN),
      await setFuelxArchived(db, "f1", { archived: true, note: "" }, ADMIN),
      await addEvidence(db, "f1", "fuelx", evidenceSchema.parse({ ...EMPTY_EVIDENCE, ...litePage }), ADMIN),
    ];
    for (const r of results) expect(r).toMatchObject({ ok: false, error: "Record not found." });
    expect(writes).toEqual([]);
  });
  it("the PowerTRONIC screen cannot add evidence to a FuelX record", async () => {
    const { db, writes } = fakeDb("FUELX_LITE");
    expect(await addEvidence(db, "f1", "powertronic", evidenceSchema.parse({ ...EMPTY_EVIDENCE, ...litePage }), ADMIN)).toMatchObject({ ok: false, error: "Record not found." });
    expect(writes).toEqual([]);
  });
  it("a bulk change lists a PowerTRONIC id as skipped", async () => {
    const { db, writes } = fakeDb("POWERTRONIC");
    const r = await bulkFuelx(db, { ids: ["f1"], op: { kind: "archive", archived: true }, note: "" }, ADMIN);
    expect(r).toMatchObject({ ok: true, updated: 0, skipped: [{ id: "f1", reason: "Not a FuelX record" }] });
    expect(writes).toEqual([]);
  });
});

describe("roles and verification", () => {
  const proof = { evidence: [{ kind: "PRODUCT_PAGE", url: litePage.url, title: null, quote: null }] };
  it("staff cannot change price, publishing, archiving or verification, also when called directly", async () => {
    const { db, writes } = fakeDb("FUELX_LITE", proof);
    const verified = fakeDb("FUELX_LITE", { ...proof, status: "OFFICIALLY_VERIFIED" });
    const results = [
      await setFuelxPrice(db, "f1", { price: 100, approve: false, note: "" }, STAFF),
      await setFuelxPublished(db, "f1", { publish: true, note: "" }, STAFF),
      await setFuelxArchived(db, "f1", { archived: true, note: "" }, STAFF),
      await setFuelxStatus(db, "f1", { status: "OFFICIALLY_VERIFIED", note: "" }, STAFF),
      await setFuelxStatus(verified.db, "f1", { status: "NEEDS_VERIFICATION", note: "" }, STAFF),
      await bulkFuelx(db, { ids: ["f1"], op: { kind: "status", status: "DISCONTINUED" }, note: "" }, STAFF),
      await reviewDuplicate(db, { a: "f1", b: "f2", kept: true, note: "two kits" }, STAFF),
    ];
    for (const r of results) expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Only an admin") });
    expect([...writes, ...verified.writes]).toEqual([]);
  });
  it.each([
    ["no evidence", []],
    ["a calibration map", [{ kind: "CALIBRATION_MAP", url: "https://powertronicecu.com/maps/a.cdat" }]],
    ["a PowerTRONIC page", [{ kind: "PRODUCT_PAGE", url: "https://powertronicecu.com/product/powertronic-duke-390/" }]],
    ["the owner's price list", [{ kind: "OWNER_PDF", url: null }]],
  ])("an admin cannot verify with %s", async (_name, evidence) => {
    const { db, writes } = fakeDb("FUELX_LITE", { evidence });
    expect(await setFuelxStatus(db, "f1", { status: "OFFICIALLY_VERIFIED", note: "" }, ADMIN)).toMatchObject({ ok: false, error: expect.stringContaining("No evidence proves FuelX Lite") });
    expect(writes).toEqual([]);
  });
  it("never stores a V3 / V4 generation on FuelX evidence", async () => {
    const created: EvidenceData[] = [];
    const { db } = fakeDb("FUELX_LITE");
    (db as { fitmentEvidence: { create: unknown } }).fitmentEvidence.create = async (a: { data: EvidenceData }) => void created.push(a.data);
    expect(await addEvidence(db, "f1", "fuelx", evidenceSchema.parse({ ...EMPTY_EVIDENCE, ...litePage, generation: "V4" }), STAFF)).toEqual({ ok: true });
    expect(created[0].generation).toBeNull();
  });
});

describe("forms, filters and labels", () => {
  it("a record needs a manufacturer, a model and years, and its evidence is checked against its product", () => {
    const ok = { ...EMPTY_FUELX_RECORD, newManufacturer: "KTM", modelName: "Duke 390", yearLabel: "2024" };
    expect(fuelxRecordSchema.safeParse(EMPTY_FUELX_RECORD).success).toBe(false);
    expect(fuelxRecordSchema.safeParse(ok).success).toBe(true);
    expect(fuelxRecordSchema.safeParse({ ...ok, line: "POWERTRONIC" }).success).toBe(false);
    const wrong = fuelxRecordSchema.safeParse({ ...ok, line: "FUELX_PRO_PLUS", evidence: { ...EMPTY_EVIDENCE, ...litePage } });
    expect(wrong.error?.issues.map((i) => i.path.join("."))).toContain("evidence.url");
  });
  it("a bulk change takes either selected ids or the filter, never both or none", () => {
    const op = { kind: "publish", publish: true };
    const match = { filters: {}, expected: 3 };
    expect(fuelxBulkSchema.safeParse({ ids: ["a"], op, note: "" }).success).toBe(true);
    expect(fuelxBulkSchema.safeParse({ match, op, note: "" }).success).toBe(true);
    expect(fuelxBulkSchema.safeParse({ ids: ["a"], match, op, note: "" }).success).toBe(false);
    expect(fuelxBulkSchema.safeParse({ ids: [], op, note: "" }).success).toBe(false);
    expect(fuelxBulkSchema.safeParse({ ids: ["a"], op: { kind: "price", price: null, approve: true }, note: "" }).success).toBe(false);
  });
  it("drops unknown filter values and always limits the list to FuelX", () => {
    const f = parseFuelxFilters((k) => ({ line: "powertronic", status: "nonsense", img: "pending" })[k]);
    expect(f).toEqual({ img: "pending" });
    expect(fuelxWhere({}, [])).toEqual({ AND: [{ productLine: FUELX_LINES }] });
    expect(fuelxWhere({ line: "pro-plus" }, [])).toEqual({ AND: [{ productLine: FUELX_LINES }, { productLine: "FUELX_PRO_PLUS" }] });
  });
  it("shows the best photo state of a listing", () => {
    const state = (...p: string[]) => imageState(p.map((permission) => ({ permission })));
    expect([state(), state("AWAITING_PERMISSION"), state("AWAITING_PERMISSION", "AUTHORIZED"), state("AUTHORIZED", "UPLOADED")]).toEqual(["none", "pending", "authorized", "uploaded"]);
  });
  it("never calls the official price an MRP on FuelX, and keeps the PowerTRONIC wording", () => {
    expect(changeFieldLabel("officialMrp", "fuelx")).toBe("Official store price");
    expect(changeFieldLabel("variant", "fuelx")).toBe("Variant / sensor configuration");
    expect(changeFieldLabel("officialMrp")).toBe("Official MRP");
  });
  it("highlights the right navigation item", () => {
    expect(matchNav("/admin/fuelx/abc")?.label).toBe("FuelX");
    expect(matchNav("/admin/fuelx/images")?.label).toBe("Official images");
    expect(matchNav("/admin/powertronic/abc")?.label).toBe("PowerTRONIC");
  });
});
