import { describe, expect, it } from "vitest";
import {
  BULK_MAX,
  EMPTY_FITMENT,
  GENERATION_PROOF_MSG,
  bulkApproveSchema,
  bulkGenerationSchema,
  bulkPriceSchema,
  bulkPublishSchema,
  filtersToQuery,
  fitmentSchema,
  generationEvidenceIssues,
  generationSchema,
  isOfficialSourceUrl,
  listingPriceSchema,
  needsOfficialGenerationProof,
  parseFitmentFilters,
  splitUrls,
} from "@/validations/powertronic";

const OFFICIAL = "https://powertronicecu.com/products/ktm-duke-390";
const OFFICIAL_RD = "https://www.racedynamics.com/powertronic-ecu/";

describe("generationEvidenceIssues", () => {
  it("requires an official https URL for V3 / V4 / multiple versions", () => {
    for (const status of ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS"]) {
      expect(needsOfficialGenerationProof(status)).toBe(true);
      const none = generationEvidenceIssues({ status, sourceUrls: [], notes: "checked" });
      expect(none.map((i) => i.message)).toContain(GENERATION_PROOF_MSG);
      const unofficial = generationEvidenceIssues({ status, sourceUrls: ["https://example.com/powertronic"], notes: "checked" });
      expect(unofficial.map((i) => i.message)).toContain(GENERATION_PROOF_MSG);
      expect(generationEvidenceIssues({ status, sourceUrls: [OFFICIAL], notes: "checked" })).toEqual([]);
      expect(generationEvidenceIssues({ status, sourceUrls: ["https://example.com/x", OFFICIAL_RD], notes: "checked" })).toEqual([]);
    }
  });

  it("rejects http and look-alike hosts as proof (reuses isOfficialSourceUrl)", () => {
    expect(isOfficialSourceUrl("http://powertronicecu.com/x")).toBe(false);
    expect(isOfficialSourceUrl("https://powertronicecu.com.evil.io/x")).toBe(false);
    expect(isOfficialSourceUrl("https://notracedynamics.com/x")).toBe(false);
    expect(isOfficialSourceUrl("https://shop.powertronicecu.com/x")).toBe(true);
    const issues = generationEvidenceIssues({ status: "V4_VERIFIED", sourceUrls: ["http://powertronicecu.com/x"], notes: "n" });
    expect(issues.some((i) => i.path === "sourceUrls")).toBe(true);
  });

  it("rejects malformed URLs and more than 10 URLs", () => {
    expect(generationEvidenceIssues({ status: "NEEDS_MANUFACTURER_CONFIRMATION", sourceUrls: ["not a url"], notes: "n" })[0]?.path).toBe("sourceUrls");
    const many = Array.from({ length: 11 }, (_, i) => `${OFFICIAL}?p=${i}`);
    expect(generationEvidenceIssues({ status: "V3_VERIFIED", sourceUrls: many, notes: "n" }).some((i) => i.message.includes("At most 10"))).toBe(true);
  });

  it("needs notes for every status, and a checked URL for 'not found'", () => {
    expect(generationEvidenceIssues({ status: "NEEDS_MANUFACTURER_CONFIRMATION", sourceUrls: [], notes: "" })).toEqual([{ path: "notes", message: expect.any(String) }]);
    expect(generationEvidenceIssues({ status: "NEEDS_MANUFACTURER_CONFIRMATION", sourceUrls: [], notes: "Asked Race Dynamics by email" })).toEqual([]);
    const nf = generationEvidenceIssues({ status: "NOT_FOUND_ON_OFFICIAL_SITE", sourceUrls: [], notes: "searched" });
    expect(nf.map((i) => i.path)).toEqual(["sourceUrls"]);
    expect(generationEvidenceIssues({ status: "NOT_FOUND_ON_OFFICIAL_SITE", sourceUrls: [OFFICIAL], notes: "searched" })).toEqual([]);
    expect(generationEvidenceIssues({ status: "MULTIPLE_VERSIONS", sourceUrls: [OFFICIAL], notes: " " })[0]?.message).toMatch(/versions/);
  });
});

describe("generationSchema (single record)", () => {
  const base = { generationStatus: "V4_VERIFIED" as const, sourceUrls: [OFFICIAL], notes: "Listed as V4 on the product page", officialProductUrl: "", changeNote: "" };
  it("accepts official evidence", () => {
    expect(generationSchema.safeParse(base).success).toBe(true);
  });
  it("rejects V4 without an official URL", () => {
    const r = generationSchema.safeParse({ ...base, sourceUrls: ["https://forum.example.com/v4"] });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["sourceUrls"]);
  });
  it("requires the official product page to be on an official host", () => {
    expect(generationSchema.safeParse({ ...base, officialProductUrl: "https://example.com/p" }).success).toBe(false);
    expect(generationSchema.safeParse({ ...base, officialProductUrl: OFFICIAL }).success).toBe(true);
  });
  it("rejects an unknown generation status", () => {
    expect(generationSchema.safeParse({ ...base, generationStatus: "V5_VERIFIED" }).success).toBe(false);
  });
});

describe("bulk targets", () => {
  it("needs either ids or match, not both and not neither", () => {
    expect(bulkApproveSchema.safeParse({ approved: true }).success).toBe(false);
    expect(bulkApproveSchema.safeParse({ ids: [], approved: true }).success).toBe(false);
    expect(bulkApproveSchema.safeParse({ ids: ["a"], approved: true }).success).toBe(true);
    expect(bulkApproveSchema.safeParse({ match: { filters: { gen: "V3_VERIFIED" }, expected: 12 }, approved: true }).success).toBe(true);
    expect(bulkApproveSchema.safeParse({ ids: ["a"], match: { filters: {}, expected: 1 }, approved: true }).success).toBe(false);
  });
  it("caps 'select all matching' at BULK_MAX and needs a positive confirmed count", () => {
    expect(bulkPublishSchema.safeParse({ match: { filters: {}, expected: BULK_MAX + 1 }, publish: true }).success).toBe(false);
    expect(bulkPublishSchema.safeParse({ match: { filters: {}, expected: 0 }, publish: true }).success).toBe(false);
    expect(bulkPublishSchema.safeParse({ match: { filters: { listing: "draft" }, expected: 3 }, publish: true }).success).toBe(true);
  });
  it("bulk generation uses the same evidence rule (note = generation notes)", () => {
    const ok = bulkGenerationSchema.safeParse({ ids: ["a"], generationStatus: "V3_VERIFIED", sourceUrls: [OFFICIAL], note: "V3 per official list" });
    expect(ok.success).toBe(true);
    const noUrl = bulkGenerationSchema.safeParse({ ids: ["a"], generationStatus: "V3_VERIFIED", sourceUrls: [], note: "x" });
    expect(noUrl.success).toBe(false);
    expect(noUrl.error?.issues.some((i) => i.path[0] === "sourceUrls")).toBe(true);
    const noNote = bulkGenerationSchema.safeParse({ ids: ["a"], generationStatus: "V3_VERIFIED", sourceUrls: [OFFICIAL], note: "" });
    expect(noNote.error?.issues.some((i) => i.path[0] === "note")).toBe(true);
  });
  it("bulk price cannot approve a cleared price", () => {
    expect(bulkPriceSchema.safeParse({ ids: ["a"], price: null, approve: true }).success).toBe(false);
    expect(bulkPriceSchema.safeParse({ ids: ["a"], price: 18999, approve: true }).success).toBe(true);
    expect(bulkPriceSchema.safeParse({ ids: ["a"], price: 0, approve: false }).success).toBe(false);
    expect(bulkPriceSchema.safeParse({ ids: ["a"], price: 99.5, approve: false }).success).toBe(false);
  });
});

describe("listing price & fitment form", () => {
  it("listingPriceSchema: whole rupees ≥ 1, cannot approve without a price", () => {
    expect(listingPriceSchema.safeParse({ price: 24999, approve: true, note: "" }).success).toBe(true);
    expect(listingPriceSchema.safeParse({ price: null, approve: true, note: "" }).success).toBe(false);
    expect(listingPriceSchema.safeParse({ price: null, approve: false, note: "" }).success).toBe(true);
  });
  it("the fitment form no longer carries the Onespot price, approval or ECU version", () => {
    const r = fitmentSchema.safeParse({ ...EMPTY_FITMENT, manufacturerId: "m1", modelName: "Duke 390", yearLabel: "2017–2019", onespotPrice: 100, priceApproved: true, ecuVersion: "V4" });
    expect(r.success).toBe(true);
    expect(r.data).not.toHaveProperty("onespotPrice");
    expect(r.data).not.toHaveProperty("priceApproved");
    expect(r.data).not.toHaveProperty("ecuVersion");
  });
  it("MRP confirmation needs a reference MRP", () => {
    const r = fitmentSchema.safeParse({ ...EMPTY_FITMENT, manufacturerId: "m1", modelName: "Duke 390", yearLabel: "2017", mrpConfirmed: true, referenceMrp: null });
    expect(r.success).toBe(false);
  });
});

describe("list filters", () => {
  it("parses the new generation / listing / MRP filters and drops invalid values", () => {
    const sp: Record<string, string> = { gen: "V4_VERIFIED", listing: "published", mrp: "DIFFERS_FROM_OFFICIAL", status: "BOGUS", price: "approved" };
    const f = parseFitmentFilters((k) => sp[k]);
    expect(f).toEqual({ gen: "V4_VERIFIED", listing: "published", mrp: "DIFFERS_FROM_OFFICIAL", price: "approved" });
    expect(parseFitmentFilters((k) => ({ listing: "live", gen: "V4" })[k])).toEqual({});
  });
  it("filtersToQuery round-trips through parseFitmentFilters", () => {
    const f = parseFitmentFilters((k) => ({ q: "duke", gen: "V3_VERIFIED", listing: "none" })[k]);
    const back = new URLSearchParams(filtersToQuery(f));
    expect(parseFitmentFilters((k) => back.get(k) ?? undefined)).toEqual(f);
  });
});

describe("splitUrls", () => {
  it("splits on lines / commas / spaces, trims and de-duplicates", () => {
    expect(splitUrls(` ${OFFICIAL}\n\n${OFFICIAL_RD}, ${OFFICIAL} `)).toEqual([OFFICIAL, OFFICIAL_RD]);
    expect(splitUrls("   ")).toEqual([]);
  });
});
