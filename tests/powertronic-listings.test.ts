import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildListingBaseSlug,
  buildListingDescriptions,
  buildListingName,
  buildListingSku,
  buildListingSlug,
  buildListingSpecs,
  buildListingTags,
  checkListingPublishable,
  isGeneratedListingName,
  isYearNotSpecified,
  listingGeneration,
  refNumber,
  slugPart,
  titleGenerations,
  type ListingInput,
} from "@/services/admin/powertronic-listings";
import { powertronicMatchingFileSchema, powertronicPdfProductsFileSchema } from "@/validations/powertronic-matching";

const input = (over: Partial<ListingInput> = {}): ListingInput => ({
  ref: "PT-042",
  manufacturerName: "KTM",
  manufacturerSlug: "ktm",
  modelName: "Duke 390",
  variant: null,
  yearLabel: "2017–2019",
  generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION",
  referenceMrp: 21500,
  ...over,
});

describe("listing name", () => {
  it("uses the generic name and the year label exactly as stored (en dash)", () => {
    expect(buildListingName(input())).toBe("PowerTRONIC ECU for KTM Duke 390 (2017–2019)");
    expect(buildListingName(input({ yearLabel: "2019–2024 & 2025" }))).toBe("PowerTRONIC ECU for KTM Duke 390 (2019–2024 & 2025)");
  });
  it("adds the variant after the model", () => {
    expect(buildListingName(input({ variant: "GEN3" }))).toBe("PowerTRONIC ECU for KTM Duke 390 GEN3 (2017–2019)");
  });
  it("handles Not specified", () => {
    expect(buildListingName(input({ manufacturerName: "Piaggio", modelName: "Vespa", yearLabel: "Not specified" }))).toBe("PowerTRONIC ECU for Piaggio Vespa (year not specified)");
    expect(isYearNotSpecified("Not specified")).toBe(true);
    expect(isYearNotSpecified("2014")).toBe(false);
  });
  it("names the generation only when V3 / V4 is verified", () => {
    expect(buildListingName(input({ generationStatus: "V3_VERIFIED" }))).toBe("PowerTRONIC V3 ECU for KTM Duke 390 (2017–2019)");
    expect(buildListingName(input({ generationStatus: "V4_VERIFIED" }))).toBe("PowerTRONIC V4 ECU for KTM Duke 390 (2017–2019)");
    for (const s of ["MULTIPLE_VERSIONS", "NEEDS_MANUFACTURER_CONFIRMATION", "NOT_FOUND_ON_OFFICIAL_SITE"]) {
      expect(buildListingName(input({ generationStatus: s }))).toBe("PowerTRONIC ECU for KTM Duke 390 (2017–2019)");
      expect(listingGeneration(s)).toBeNull();
    }
  });
});

describe("titles and ECU generations", () => {
  it("finds the generation a title claims, but not the V3 of a Yamaha R15 V3", () => {
    const r15 = { modelName: "R15 V3", variant: null };
    expect(titleGenerations("PowerTRONIC ECU for Yamaha R15 V3 (2018–2021)", r15)).toEqual([]);
    expect(titleGenerations("PowerTRONIC V4 ECU for Yamaha R15 V3 (2018–2021)", r15)).toEqual(["V4"]);
    expect(titleGenerations("powertronic v-3 / V 4 kit", r15)).toEqual(["V3", "V4"]);
    expect(titleGenerations("PowerTRONIC ECU for KTM Duke 390", { modelName: "Duke 390", variant: "" })).toEqual([]);
  });
  it("recognises only its own names", () => {
    for (const generationStatus of ["V3_VERIFIED", "V4_VERIFIED", "NOT_FOUND_ON_OFFICIAL_SITE"]) expect(isGeneratedListingName(buildListingName(input({ generationStatus })), input())).toBe(true);
    expect(isGeneratedListingName("PowerTRONIC V4 ECU for KTM Duke 390", input())).toBe(false);
  });
});

describe("listing SKU", () => {
  it("is RD-PT-ECU-<ref number>", () => {
    expect(buildListingSku("PT-042")).toBe("RD-PT-ECU-042");
    expect(buildListingSku("PT-173")).toBe("RD-PT-ECU-173");
    expect(refNumber("pt-001")).toBe("001");
  });
  it.each([null, "", "042", "PTA-01", "PT-"])("rejects ref %j", (ref) => {
    expect(() => buildListingSku(ref)).toThrow();
  });
});

describe("listing slug", () => {
  it("builds manufacturer-model-years with en dashes and & turned into URL-safe parts", () => {
    expect(buildListingBaseSlug(input())).toBe("powertronic-ecu-ktm-duke-390-2017-2019");
    expect(buildListingBaseSlug(input({ manufacturerSlug: "royal-enfield", modelName: "Himalayan 411 EFI (BS6)", yearLabel: "2019–2024 & 2025" }))).toBe(
      "powertronic-ecu-royal-enfield-himalayan-411-efi-bs6-2019-2024-and-2025",
    );
    expect(slugPart("Café — R/T")).toBe("cafe-r-t");
  });
  it("includes the variant and handles Not specified", () => {
    expect(buildListingBaseSlug(input({ variant: "GEN3" }))).toBe("powertronic-ecu-ktm-duke-390-gen3-2017-2019");
    expect(buildListingBaseSlug(input({ manufacturerSlug: "piaggio", modelName: "Vespa", yearLabel: "Not specified" }))).toBe("powertronic-ecu-piaggio-vespa-year-not-specified");
  });
  it("appends the ref number on a collision", () => {
    const taken = new Set(["powertronic-ecu-ktm-duke-390-2017-2019"]);
    expect(buildListingSlug(input(), (s) => taken.has(s))).toBe("powertronic-ecu-ktm-duke-390-2017-2019-042");
    taken.add("powertronic-ecu-ktm-duke-390-2017-2019-042");
    expect(buildListingSlug(input(), (s) => taken.has(s))).toBe("powertronic-ecu-ktm-duke-390-2017-2019-pt-042");
    expect(buildListingSlug(input(), () => false)).toBe("powertronic-ecu-ktm-duke-390-2017-2019");
    expect(() => buildListingSlug(input(), () => true)).toThrow();
  });
});

describe("listing specs, tags and copy", () => {
  it("lists the PDF MRP and a to-be-confirmed generation", () => {
    expect(buildListingSpecs(input())).toEqual([
      { label: "Product type", value: "Motorcycle Piggyback ECU" },
      { label: "Motorcycle", value: "KTM Duke 390" },
      { label: "Model years", value: "2017–2019" },
      { label: "ECU generation", value: "To be confirmed" },
      { label: "MRP (Race Dynamics 2026 price list)", value: "₹21,500" },
    ]);
  });
  it("names a verified generation and omits a missing MRP", () => {
    const specs = buildListingSpecs(input({ generationStatus: "V4_VERIFIED", referenceMrp: null }));
    expect(specs.find((s) => s.label === "ECU generation")?.value).toBe("PowerTRONIC V4");
    expect(specs.some((s) => s.label.startsWith("MRP"))).toBe(false);
  });
  it("tags the collection and the verified generation only", () => {
    expect(buildListingTags(input())).toEqual(["powertronic", "piggyback-ecu", "collection:powertronic"]);
    expect(buildListingTags(input({ generationStatus: "V3_VERIFIED" }))).toEqual(["powertronic", "piggyback-ecu", "collection:powertronic", "powertronic-v3"]);
    expect(buildListingTags(input({ generationStatus: "MULTIPLE_VERSIONS" }))).not.toContain("powertronic-v4");
  });
  it("writes generation-neutral copy with no dealer claim", () => {
    const d = buildListingDescriptions(input({ yearLabel: "Not specified" }));
    expect(d.shortDescription).toContain("(year not specified)");
    expect(`${d.shortDescription} ${d.description}`).not.toMatch(/\bV[34]\b|authori[sz]ed|official dealer|dealership/i);
  });
});

describe("checkListingPublishable", () => {
  const ok = { status: "OFFICIALLY_VERIFIED", isActive: true, generationStatus: "V3_VERIFIED", isDuplicateCandidate: false };
  const priced = { price: 24000, priceApproved: true };

  it("passes when every rule holds", () => {
    expect(checkListingPublishable(ok, priced)).toEqual({ ok: true, reasons: [] });
    expect(checkListingPublishable({ ...ok, generationStatus: "V4_VERIFIED" }, priced).ok).toBe(true);
    expect(checkListingPublishable({ ...ok, generationStatus: "MULTIPLE_VERSIONS" }, priced).ok).toBe(true);
  });
  it.each(["SOURCE_DOCUMENT", "NEEDS_VERIFICATION", "DISCONTINUED", "NOT_CURRENTLY_SUPPORTED"])("blocks fitment status %s", (status) => {
    expect(checkListingPublishable({ ...ok, status }, priced).ok).toBe(false);
  });
  it.each(["NEEDS_MANUFACTURER_CONFIRMATION", "NOT_FOUND_ON_OFFICIAL_SITE"])("blocks generation %s", (generationStatus) => {
    expect(checkListingPublishable({ ...ok, generationStatus }, priced).ok).toBe(false);
  });
  it("needs an approved price above 0", () => {
    expect(checkListingPublishable(ok, { price: 24000, priceApproved: false }).ok).toBe(false);
    expect(checkListingPublishable(ok, { price: 0, priceApproved: true }).ok).toBe(false);
    expect(checkListingPublishable(ok, null).reasons[0]).toMatch(/No listing product/);
  });
  it("blocks inactive and duplicate-candidate fitments, and fails closed without the duplicate check", () => {
    expect(checkListingPublishable({ ...ok, isActive: false }, priced).ok).toBe(false);
    expect(checkListingPublishable({ ...ok, isDuplicateCandidate: true }, priced).ok).toBe(false);
    const { isDuplicateCandidate: _omit, ...noDup } = ok;
    void _omit;
    expect(checkListingPublishable(noDup, priced).ok).toBe(false);
  });
  it("blocks a title that names a generation the fitment does not prove", () => {
    const named = (name: string, generationStatus: string) => checkListingPublishable({ ...ok, generationStatus, modelName: "R15 V3", variant: null }, { ...priced, name }).ok;
    expect(named("PowerTRONIC V3 ECU for Yamaha R15 V3", "V3_VERIFIED")).toBe(true);
    expect(named("PowerTRONIC V4 ECU for Yamaha R15 V3", "V3_VERIFIED")).toBe(false);
    expect(named("PowerTRONIC ECU for Yamaha R15 V3", "V4_VERIFIED")).toBe(true);
    expect(named("PowerTRONIC V4 ECU for Yamaha R15 V3", "MULTIPLE_VERSIONS")).toBe(false);
  });
  it("needs a generation for PowerTRONIC only", () => {
    const f = { ...ok, generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION" };
    expect(checkListingPublishable({ ...f, productLine: "POWERTRONIC" }, priced).ok).toBe(false);
    expect(checkListingPublishable({ ...f, productLine: "FUELX_PRO_PLUS" }, priced)).toEqual({ ok: true, reasons: [] });
    expect(checkListingPublishable({ ...f, productLine: "FUELX_LITE", status: "NEEDS_VERIFICATION" }, priced).ok).toBe(false);
  });
  it("lists every failing reason", () => {
    const r = checkListingPublishable({ status: "NEEDS_VERIFICATION", isActive: false, generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", isDuplicateCandidate: true }, { price: 0, priceApproved: false });
    expect(r.reasons).toHaveLength(6);
  });
});

describe("matching file schema", () => {
  const row = (over: Record<string, unknown> = {}) => ({
    ref: "PT-042",
    generationStatus: "V4_VERIFIED",
    generationSourceUrls: ["https://powertronicecu.com/powertronic-v4-shop-by-bike/"],
    generationNotes: "Listed on the V4 shop-by-bike page",
    officialProductUrl: "https://powertronicecu.com/product/powertronic-ktm-duke-390/",
    mrpVerification: "MATCHES_OFFICIAL",
    officialMrp: null,
    discrepancyNotes: null,
    imageMatchStatus: "GALLERY_PHOTO",
    ...over,
  });
  const parse = (rows: unknown[], extra: Record<string, unknown> = {}) => powertronicMatchingFileSchema.safeParse({ rows, ...extra });

  it("accepts a well-formed file", () => {
    const r = parse([row(), row({ ref: "PT-043", generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", generationSourceUrls: [] })], { checkedAt: "2026-12-08T12:00:00Z" });
    expect(r.success).toBe(true);
  });
  it("defaults missing source URLs to [] and keeps absent optional keys absent", () => {
    const r = parse([{ ref: "PT-001", generationStatus: "NOT_FOUND_ON_OFFICIAL_SITE" }]);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.rows[0].generationSourceUrls).toEqual([]);
      expect("officialProductUrl" in r.data.rows[0]).toBe(false);
    }
  });
  it("requires an official source URL for a verified generation", () => {
    expect(parse([row({ generationSourceUrls: [] })]).success).toBe(false);
    expect(parse([row({ generationStatus: "MULTIPLE_VERSIONS", generationSourceUrls: [] })]).success).toBe(false);
    expect(parse([row({ generationSourceUrls: ["https://example.com/powertronic"] })]).success).toBe(false);
    expect(parse([row({ generationSourceUrls: ["http://powertronicecu.com/x"] })]).success).toBe(false);
  });
  it("rejects unofficial product URLs, bad refs, unknown enums and duplicates", () => {
    expect(parse([row({ officialProductUrl: "https://powertronicecu.com.evil.example/x" })]).success).toBe(false);
    expect(parse([row({ ref: "42" })]).success).toBe(false);
    expect(parse([row({ generationStatus: "V5_VERIFIED" })]).success).toBe(false);
    expect(parse([row({ imageMatchStatus: "MAYBE" })]).success).toBe(false);
    expect(parse([row(), row()]).success).toBe(false);
  });
  it("checks MRP verification against officialMrp", () => {
    expect(parse([row({ mrpVerification: "DIFFERS_FROM_OFFICIAL", officialMrp: null })]).success).toBe(false);
    expect(parse([row({ mrpVerification: "DIFFERS_FROM_OFFICIAL", officialMrp: 23000, discrepancyNotes: "Official site lists ₹23,000" })]).success).toBe(true);
    expect(parse([row({ mrpVerification: "PDF_ONLY", officialMrp: 23000 })]).success).toBe(false);
    expect(parse([row({ officialMrp: 21500.5 })]).success).toBe(false);
  });
  it("validates the PDF products file and keeps printed text untouched", () => {
    const r = powertronicPdfProductsFileSchema.safeParse({
      sourcePdf: "POWERTRONIC Pricelist 2026.pdf",
      extractedAt: "2026-12-08T15:23:00Z",
      products: [{ existingRef: "PT-105", pdfPage: 4, manufacturer: "Piaggio", model: "Vespa", yearLabel: "-", mrp: 21500, currency: "INR" }],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.products[0].yearLabel).toBe("-");
    expect(powertronicPdfProductsFileSchema.safeParse({ extractedAt: "2026-12-08T15:23:00Z", products: [{ existingRef: "PT-1", pdfPage: 0, manufacturer: "A", model: "B", yearLabel: "2014" }] }).success).toBe(false);
  });
});
