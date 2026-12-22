import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findDuplicateCandidates, fitmentKey, parseYearLabel } from "@/lib/powertronic/years";
import { customerFitmentView, FITMENT_STATUSES } from "@/lib/powertronic/constants";
import { FITMENT_CSV_COLUMNS, parseCsv, parseFitmentCsv, rowToCsvRecord, serializeFitmentsCsv, splitCsvList, type FitmentCsvRow } from "@/lib/powertronic/csv";
import { isOfficialUrl, matchManufacturer } from "@/services/admin/powertronic-import";

describe("parseYearLabel", () => {
  it("parses a single year", () => {
    const p = parseYearLabel("2014");
    expect(p).toMatchObject({ years: [2014], yearFrom: 2014, yearTo: 2014, specified: true });
  });
  it("parses an en-dash range", () => {
    expect(parseYearLabel("2017–2018").years).toEqual([2017, 2018]);
  });
  it("parses a range with a gap", () => {
    const p = parseYearLabel("2016–2021 & 2023");
    expect(p.years).toEqual([2016, 2017, 2018, 2019, 2020, 2021, 2023]);
    expect(p.years).not.toContain(2022);
    expect(p.yearFrom).toBe(2016);
    expect(p.yearTo).toBe(2023);
    expect(p.segments).toEqual([
      [2016, 2021],
      [2023, 2023],
    ]);
  });
  it("parses separate years joined with &", () => {
    expect(parseYearLabel("2020 & 2021").years).toEqual([2020, 2021]);
  });
  it("treats Not specified as no years", () => {
    expect(parseYearLabel("Not specified")).toMatchObject({ years: [], yearFrom: null, yearTo: null, specified: false });
  });
  it("accepts a hyphen as the range separator", () => {
    expect(parseYearLabel("2017-2019").years).toEqual([2017, 2018, 2019]);
    expect(parseYearLabel("2017 - 2019").years).toEqual(parseYearLabel("2017–2019").years);
  });
  it.each(["20x4", "2019–2017", "1900", "2014 to 2016", "abc"])("throws on %j", (label) => {
    expect(() => parseYearLabel(label)).toThrow();
  });
});

describe("fitmentKey", () => {
  it("is stable across dash style, spacing and case", () => {
    const a = fitmentKey("royal-enfield", "Continental GT 650", null, "2018–2020");
    expect(fitmentKey("royal-enfield", "continental gt-650", "", "2018 - 2020")).toBe(a);
    expect(fitmentKey("royal-enfield", "Continental GT 650", undefined, "2018—2020")).toBe(a);
    expect(a).toBe("royal-enfield|continentalgt650||2018–2020");
  });
  it("differs for different years, variants and manufacturers", () => {
    const a = fitmentKey("ktm", "Duke 390", null, "2017–2019");
    expect(fitmentKey("ktm", "Duke 390", null, "2020–2023")).not.toBe(a);
    expect(fitmentKey("ktm", "Duke 390", "GEN3", "2017–2019")).not.toBe(a);
    expect(fitmentKey("husqvarna", "Duke 390", null, "2017–2019")).not.toBe(a);
  });
});

describe("findDuplicateCandidates", () => {
  const row = (id: string, manufacturer: string, model: string, yearLabel: string) => ({ id, manufacturer, model, yearLabel, years: parseYearLabel(yearLabel).years });
  const rows = [
    row("PT-063", "Kawasaki", "ZX 6R", "2005–2006"),
    row("PT-064", "Kawasaki", "ZX 6R", "2006–2007"),
    row("PT-161", "Yamaha", "R15 V2", "2011–2014"),
    row("PT-162", "Yamaha", "R15 V2", "2014–2017"),
    row("PT-114", "Royal Enfield", "Continental GT 650", "2018–2020"),
    row("PT-116", "Royal Enfield", "Continental GT 650", "2020–2022"),
    row("PT-118", "Royal Enfield", "Continental GT 650", "2023–2024"),
    row("PT-115", "Royal Enfield", "Interceptor 650", "2018–2020"),
    row("PT-117", "Royal Enfield", "Interceptor 650", "2020–2022"),
    row("PT-080", "KTM", "Duke 390", "2020–2023"),
    row("PT-090", "KTM", "Duke 390 GEN3", "2023–2024"),
  ];
  const pairs = findDuplicateCandidates(rows).map((c) => c.ids.join("+"));

  it("flags exactly the four known overlapping pairs", () => {
    expect(pairs.sort()).toEqual(["PT-063+PT-064", "PT-114+PT-116", "PT-115+PT-117", "PT-161+PT-162"]);
  });
  it("does not flag different models (Duke 390 vs Duke 390 GEN3) or non-overlapping generations", () => {
    expect(pairs).not.toContain("PT-080+PT-090");
    expect(pairs).not.toContain("PT-116+PT-118");
  });
  it("matches the duplicate candidates recorded in the dataset", () => {
    const ds = JSON.parse(readFileSync(join(__dirname, "..", "data", "powertronic-compatibility.json"), "utf8"));
    const all = findDuplicateCandidates(
      ds.records.map((r: { ref: string; manufacturer: string; model: string; variant: string | null; yearLabel: string }) => ({
        id: r.ref,
        manufacturer: r.manufacturer,
        model: r.model,
        variant: r.variant,
        yearLabel: r.yearLabel,
        years: parseYearLabel(r.yearLabel).years,
      })),
    );
    expect(all.map((c) => c.ids.join("+")).sort()).toEqual(ds.duplicateCandidates.map((c: { refs: string[] }) => c.refs.join("+")).sort());
  });
});

describe("PowerTRONIC CSV", () => {
  const blank = Object.fromEntries(FITMENT_CSV_COLUMNS.map((c) => [c, ""])) as FitmentCsvRow;
  const tricky: FitmentCsvRow = {
    ...blank,
    id: "abc123",
    ref: "PT-112",
    manufacturer: "Royal Enfield",
    model: 'Himalayan 411 EFI (BS6) "Type I", with choke',
    year_label: "2016–2021 & 2023",
    reference_mrp_inr: "21500",
    mrp_confirmed: "no",
    price_approved: "no",
    status: "NEEDS_VERIFICATION",
    source_type: "SOURCE_DOCUMENT",
    source_ref: "Owner images, transcribed 2026-12-08 (PT-112)",
    active: "yes",
    admin_notes: "Official price ₹21,500 differs\nsecond line",
    motorcycle_slug: "royal-enfield-himalayan-411",
    pdf_file: "POWERTRONIC Pricelist 2026.pdf",
    pdf_page: "4",
    pdf_year_text: "2016-2021 & 2023",
    generation_status: "V3_VERIFIED",
    generation_source_urls: "https://powertronicecu.com/a | https://racedynamics.com/b",
    listing_sku: "RD-PT-ECU-112",
    listing_status: "DRAFT",
    onespot_price_inr: "0",
  };

  it("uses the contract column order", () => {
    expect(FITMENT_CSV_COLUMNS.join(",")).toBe(
      "id,ref,manufacturer,model,variant,year_label,reference_mrp_inr,mrp_confirmed,pdf_file,pdf_page,pdf_manufacturer_text,pdf_model_text,pdf_year_text,mrp_verification,official_mrp_inr,generation_status,generation_source_urls,official_product_url,discrepancy_notes,status,source_type,source_ref,source_url,last_verified_at,active,admin_notes,motorcycle_slug,listing_sku,listing_status,onespot_price_inr,price_approved,updated_at",
    );
  });

  it("serialises with a BOM and CRLF and round-trips commas, quotes, ₹, en dash and newlines", () => {
    const out = serializeFitmentsCsv([tricky, { ...blank, model: "Plain", admin_notes: "=HYPERLINK(1)" }]);
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out.endsWith("\r\n")).toBe(true);
    expect(out.split("\r\n")[0]).toBe("﻿" + FITMENT_CSV_COLUMNS.join(","));
    expect(out).toContain("'=HYPERLINK(1)"); // formula guard
    const parsed = parseFitmentCsv(out);
    expect(parsed.columns).toEqual([...FITMENT_CSV_COLUMNS]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].values).toEqual(tricky);
    expect(parsed.rows[1].values.admin_notes).toBe("=HYPERLINK(1)");
    // the second record starts after the embedded newline in the first one
    expect(parsed.rows[0].line).toBe(2);
    expect(parsed.rows[1].line).toBe(4);
  });

  it("parses RFC 4180 edge cases", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","he said ""hi"""\r\n,\n')).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"'],
      ["", ""],
    ]);
    expect(parseCsv("a,b\nc,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(() => parseCsv('a,"unterminated')).toThrow();
  });

  it("builds a record from a fitment row", () => {
    const rec = rowToCsvRecord({
      id: "f1",
      ref: "PT-001",
      modelName: "RSV4",
      variant: null,
      yearLabel: "2014",
      referenceMrp: 46500,
      mrpConfirmedAt: new Date("2026-12-08T10:00:00Z"),
      pdfFile: "POWERTRONIC Pricelist 2026.pdf",
      pdfPage: 2,
      pdfModelText: "RSV4",
      pdfYearText: "2014",
      pdfManufacturerText: "Aprilia",
      mrpVerification: "PDF_ONLY",
      officialMrp: null,
      generationStatus: "V4_VERIFIED",
      generationSourceUrls: ["https://powertronicecu.com/x", "https://racedynamics.com/y"],
      officialProductUrl: null,
      discrepancyNotes: null,
      status: "OFFICIALLY_VERIFIED",
      sourceType: "OFFICIAL_WEBSITE",
      sourceRef: null,
      sourceUrl: "https://racedynamics.com/x",
      lastVerifiedAt: "2026-12-08T10:00:00.000Z",
      isActive: true,
      adminNotes: null,
      updatedAt: new Date("2026-12-09T10:00:00Z"),
      manufacturer: { name: "Aprilia" },
      motorcycle: null,
      listingProduct: { sku: "RD-PT-ECU-001", status: "DRAFT", price: 24000, priceApproved: true, updatedAt: "2026-12-10T10:00:00.000Z" },
    });
    expect(rec).toMatchObject({
      manufacturer: "Aprilia",
      model: "RSV4",
      reference_mrp_inr: "46500",
      mrp_confirmed: "yes",
      pdf_page: "2",
      pdf_model_text: "RSV4",
      generation_status: "V4_VERIFIED",
      generation_source_urls: "https://powertronicecu.com/x | https://racedynamics.com/y",
      listing_sku: "RD-PT-ECU-001",
      listing_status: "DRAFT",
      onespot_price_inr: "24000",
      price_approved: "yes",
      active: "yes",
      last_verified_at: "2026-12-08T10:00:00.000Z",
      motorcycle_slug: "",
      updated_at: "2026-12-10T10:00:00.000Z", // the later of record and listing
    });
    expect(Object.keys(rec)).toEqual([...FITMENT_CSV_COLUMNS]);
    expect(splitCsvList(rec.generation_source_urls)).toEqual(["https://powertronicecu.com/x", "https://racedynamics.com/y"]);
  });

  it("exports empty listing columns when the fitment has no listing yet", () => {
    const rec = rowToCsvRecord({
      id: "f2", ref: "PT-002", modelName: "RS457", variant: null, yearLabel: "2024", referenceMrp: 25500, mrpConfirmedAt: null,
      pdfFile: null, pdfPage: null, mrpVerification: "PDF_ONLY", officialMrp: null, generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION",
      generationSourceUrls: [], officialProductUrl: null, discrepancyNotes: null, status: "NEEDS_VERIFICATION", sourceType: "SOURCE_DOCUMENT",
      sourceRef: null, sourceUrl: null, lastVerifiedAt: null, isActive: true, adminNotes: null, manufacturer: { name: "Aprilia" }, listingProduct: null,
    });
    expect(rec).toMatchObject({ listing_sku: "", listing_status: "", onespot_price_inr: "", price_approved: "", generation_source_urls: "" });
  });
});

describe("customer display rules", () => {
  it("never presents an unverified record as confirmed", () => {
    for (const status of ["SOURCE_DOCUMENT", "NEEDS_VERIFICATION", "DISCONTINUED", "NOT_CURRENTLY_SUPPORTED"] as const) {
      expect(customerFitmentView({ status, isActive: true }).confirmed).toBe(false);
    }
    expect(customerFitmentView({ status: "OFFICIALLY_VERIFIED", isActive: true }).confirmed).toBe(true);
  });
  it("never presents discontinued / unsupported records as available", () => {
    expect(customerFitmentView({ status: "DISCONTINUED", isActive: true }).available).toBe(false);
    expect(customerFitmentView({ status: "NOT_CURRENTLY_SUPPORTED", isActive: true }).available).toBe(false);
  });
  it("hides inactive records whatever their status", () => {
    for (const status of FITMENT_STATUSES) {
      const v = customerFitmentView({ status, isActive: false });
      expect(v.visible).toBe(false);
      expect(v.confirmed).toBe(false);
      expect(v.available).toBe(false);
    }
  });
});

describe("manufacturer mapping and official URLs", () => {
  const rows = [
    { id: "1", name: "BMW Motorrad", slug: "bmw-motorrad" },
    { id: "2", name: "Royal Enfield", slug: "royal-enfield" },
    { id: "3", name: "Harley-Davidson", slug: "harley-davidson" },
  ];
  it("maps source names, headings and slugs onto existing rows", () => {
    expect(matchManufacturer(rows, "BMW")?.id).toBe("1");
    expect(matchManufacturer(rows, "bmw")?.id).toBe("1");
    expect(matchManufacturer(rows, "ROYAL ENFIELD")?.id).toBe("2");
    expect(matchManufacturer(rows, "royal-enfield")?.id).toBe("2");
    expect(matchManufacturer(rows, "HARLEY-DAVIDSON")?.id).toBe("3");
    expect(matchManufacturer(rows, "Aprilia")).toBeNull();
  });
  it("accepts only https URLs on the official domains", () => {
    expect(isOfficialUrl("https://racedynamics.com/powertronic-ecu/")).toBe(true);
    expect(isOfficialUrl("https://www.powertronicecu.com/ktm")).toBe(true);
    expect(isOfficialUrl("http://racedynamics.com/")).toBe(false);
    expect(isOfficialUrl("https://racedynamics.com.evil.example/")).toBe(false);
    expect(isOfficialUrl("https://notracedynamics.com/")).toBe(false);
    expect(isOfficialUrl(null)).toBe(false);
  });
});

describe("motorcycle link file", () => {
  it("references existing dataset records once each", () => {
    const ds = JSON.parse(readFileSync(join(__dirname, "..", "data", "powertronic-compatibility.json"), "utf8"));
    const links: { ref: string; motorcycleSlug: string; reason: string }[] = JSON.parse(readFileSync(join(__dirname, "..", "data", "powertronic-motorcycle-links.json"), "utf8"));
    const refs = new Set(ds.records.map((r: { ref: string }) => r.ref));
    for (const l of links) {
      expect(refs.has(l.ref), l.ref).toBe(true);
      expect(l.motorcycleSlug).toMatch(/^[a-z0-9-]+$/);
      expect(l.reason.length).toBeGreaterThan(5);
    }
    expect(new Set(links.map((l) => l.ref)).size).toBe(links.length);
  });
});
