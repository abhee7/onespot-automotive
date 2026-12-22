import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMPAT_LABEL, filterFuelx, fuelxHref, parseFuelxFilters, resolveLine, type FuelxEntry } from "@/lib/ecu/compat";
import { classifyOfficialUrl, isOfficialPage, provenGenerations, provesCompatibility } from "@/lib/ecu/evidence";
import { lineFromFamily, LINES } from "@/lib/ecu/families";
import { parseOfficialTitle } from "@/lib/ecu/parse-title";
import { modelsOverlap, normaliseUrl } from "@/services/admin/catalogue/ecu-link";
import { ecuRecordChanges, evaluateEcuRecord, fuelxCopy, fuelxListingSlug, isEcuRecord, mapEcuRecord, showsAnotherMotorcycle, type EcuRecord } from "@/services/admin/catalogue/ecu-map";
import { printedYears } from "@/services/admin/catalogue/ecu-research";
import { evaluateRecord } from "@/services/admin/catalogue/evaluate";
import { CATALOGUE_SOURCES, getSourceDef, isSourceKey, RACE_DYNAMICS_SOURCE_KEY } from "@/services/admin/catalogue/sources";
import { loadSourceFile } from "@/services/admin/catalogue/sync";

const records = (await loadSourceFile("data/race-dynamics-products.json")) as EcuRecord[];
const ofFamily = (f: string) => records.filter((r) => r.fitment.family === f);

describe("official catalogue extract", () => {
  it("holds the complete catalogue, with every record recognised", () => {
    expect(records).toHaveLength(645);
    expect(ofFamily("POWERTRONIC_ECU")).toHaveLength(212);
    expect(ofFamily("FUELX_LITE")).toHaveLength(204);
    expect(ofFamily("FUELX_PRO_PLUS")).toHaveLength(225);
    expect(records.every(isEcuRecord)).toBe(true);
    expect(new Set(records.map((r) => String(r.sourceProductId))).size).toBe(645);
  });
  it("expands shared descriptions", () => {
    expect(ofFamily("FUELX_LITE")[0].sourceDescriptionHtml).toMatch(/\S/);
  });
  it("fails loudly when a description is missing", async () => {
    const raw = JSON.parse(readFileSync("data/race-dynamics-products.json", "utf8"));
    await expect(loadSourceFile({ ...raw, descriptions: {} })).rejects.toThrow(/missing from the extract/);
  });
  it("reads manufacturer, model and years for every motorcycle-specific product", () => {
    const missing = records.filter((r) => lineFromFamily(r.fitment.family)).filter((r) => !r.fitment.manufacturer || !r.fitment.model || !r.fitment.years.length);
    expect(missing.map((r) => r.title)).toEqual([]);
  });
});

describe("title parser", () => {
  it("keeps sensor and market configuration apart from the model", () => {
    const p = parseOfficialTitle("PowerTRONIC Honda NX 500 (2024) India Spec only");
    expect(p).toMatchObject({ family: "POWERTRONIC_ECU", manufacturer: "Honda", years: [2024] });
    expect(p.configuration).toMatch(/India Spec only/i);
  });
  it("separates Lite from Pro+", () => {
    expect(parseOfficialTitle("FuelX Pro+ Hero Xpulse 200 2V (2020-2021)")).toMatchObject({ family: "FUELX_PRO_PLUS", years: [2020, 2021] });
    expect(parseOfficialTitle("FuelX Lite – Aprilia RS 457 INDIA SPEC ONLY (2024)").family).toBe("FUELX_LITE");
  });
});

describe("evidence rules", () => {
  const page = "https://powertronicecu.com/product/powertronic-ktm-duke-160-2026/";
  const fuelx = "https://powertronicecu.com/product/fuelx-lite-aprilia-rs457-india-spec-only-2024/";
  const map = "https://powertronicecu.com/ktm-map/";
  it("accepts specific official pages only", () => {
    expect(isOfficialPage(page)).toBe(true);
    for (const bad of ["https://powertronicecu.com/", "http://powertronicecu.com/product/x/", "https://powertronicecu.com.evil.test/product/x", "https://u:p@powertronicecu.com/product/x/", "javascript:alert(1)", "", null]) expect(isOfficialPage(bad)).toBe(false);
  });
  it("never lets a calibration map prove compatibility or a generation", () => {
    expect(classifyOfficialUrl(map)).toBe("CALIBRATION_MAP");
    const e = [{ kind: "CALIBRATION_MAP" as const, url: map, generation: "V3" }];
    expect(provesCompatibility(e, "POWERTRONIC")).toBe(false);
    expect(provenGenerations(e)).toEqual({ V3: false, V4: false });
  });
  it("never carries PowerTRONIC evidence over to FuelX or the other way round", () => {
    const pt = [{ kind: "PRODUCT_PAGE" as const, url: page }];
    const fx = [{ kind: "PRODUCT_PAGE" as const, url: fuelx }];
    expect(provesCompatibility(pt, "POWERTRONIC")).toBe(true);
    expect(provesCompatibility(pt, "FUELX_LITE")).toBe(false);
    expect(provesCompatibility(fx, "FUELX_LITE")).toBe(true);
    expect(provesCompatibility(fx, "POWERTRONIC")).toBe(false);
  });
  it("does not infer V4 from V3", () => {
    expect(provenGenerations([{ kind: "PRODUCT_PAGE", url: page, generation: "V3" }])).toEqual({ V3: true, V4: false });
  });
  it("uses generations for PowerTRONIC only", () => {
    expect(Object.values(LINES).filter((l) => l.hasGeneration).map((l) => l.line)).toEqual(["POWERTRONIC"]);
  });
});

describe("mapping to drafts", () => {
  it("gives every FuelX record its own name, SKU and address", () => {
    const mapped = records.filter((r) => r.fitment.family.startsWith("FUELX")).map(mapEcuRecord);
    expect(new Set(mapped.map((m) => m.sku)).size).toBe(429);
    expect(new Set(mapped.map((m) => m.handle)).size).toBe(429);
    for (const m of mapped) {
      expect(m.handle).toMatch(/^fuelx-(lite|pro-plus)-[a-z0-9-]+$/);
      expect(m.sourcePrice).toBeGreaterThan(0);
      expect(m.variants).toEqual([]);
      expect(m.categorySlug).toBe("ecu-fuel-management");
    }
  });
  it("uses our own attributed wording, without the manufacturer's performance claims", () => {
    for (const r of records.filter((x) => x.fitment.family.startsWith("FUELX"))) {
      const c = fuelxCopy(r.fitment.family as "FUELX_LITE", r.fitment);
      expect(`${c.description} ${c.shortDescription}`).not.toMatch(/\d+\s*%|dealer|authori[sz]ed/i);
    }
  });
  it("distinguishes configurations in the address", () => {
    const b = { manufacturer: "Royal Enfield", manufacturerSlug: "royal-enfield", model: "Bear 650", yearLabel: "2025" };
    expect(fuelxListingSlug("FUELX_PRO_PLUS", { ...b, configuration: "Three O2 Sensor" })).toBe("fuelx-pro-plus-royal-enfield-bear-650-three-o2-sensor-2025");
    expect(fuelxListingSlug("FUELX_PRO_PLUS", { ...b, configuration: null })).toBe("fuelx-pro-plus-royal-enfield-bear-650-2025");
  });
  it("holds PowerTRONIC records for matching, and everything that is not a kit", () => {
    const pt = ofFamily("POWERTRONIC_ECU")[0];
    expect(evaluateEcuRecord(pt).status).toBe("NEEDS_REVIEW");
    expect(evaluateEcuRecord(pt, { linkChecked: true }).status).toBe("READY_TO_IMPORT");
    expect(ofFamily("OTHER").map((r) => evaluateEcuRecord(r, { linkChecked: true }).status)).toEqual(["NEEDS_REVIEW", "NEEDS_REVIEW"]);
  });
  it("lets a FuelX draft be imported while its photos wait for permission", () => {
    expect(evaluateRecord(ofFamily("FUELX_LITE")[0], { imagesAuthorized: false, descriptionsAuthorized: false }).status).toBe("READY_TO_IMPORT");
  });
  it("holds back dyno charts that name another motorcycle, and leaves every listing a product photo", () => {
    const held = records.filter((r) => r.fitment.family.startsWith("FUELX")).flatMap((r) => r.images.filter((i) => showsAnotherMotorcycle(i.url, r.fitment.model)).map(() => r.fitment.model));
    expect(held).toHaveLength(13);
    expect([...new Set(held)].sort()).toEqual(["125", "Adventure 250", "Adventure 390 R", "ENDURO R 390", "RC 390", "SMC R 390", "Scram 411", "XMR 210"]);
    for (const r of records.filter((x) => x.fitment.family.startsWith("FUELX"))) expect(showsAnotherMotorcycle(r.images[0].url, r.fitment.model)).toBe(false);
    expect(showsAnotherMotorcycle("https://powertronicecu.com/wp-content/uploads/KTM-Duke-390-2012-2023-1.jpg", "Duke 390")).toBe(false);
  });
  it("reports source changes", () => {
    const r = ofFamily("FUELX_LITE")[0];
    expect(ecuRecordChanges(r, r)).toBeNull();
    expect(ecuRecordChanges(r, { ...r, variants: [{ ...r.variants[0], price: "1.00" }] })).toHaveProperty("sourcePrice");
  });
});

describe("matching with existing records", () => {
  it("compares addresses without query, case or trailing slash", () => {
    expect(normaliseUrl("https://powertronicecu.com/product/ABC/?x=1")).toBe("https://powertronicecu.com/product/abc");
  });
  it("finds the same motorcycle family without confusing short names", () => {
    expect(modelsOverlap("Svartpilen/Vitpilen 401", "Svartpilen 401")).toBe(true);
    expect(modelsOverlap("CB 350", "CB350RS")).toBe(true);
    expect(modelsOverlap("R1", "R125")).toBe(false);
    expect(modelsOverlap("Z900", "Z650")).toBe(false);
  });
});

describe("sources", () => {
  it("starts a new manufacturer without any permission", () => {
    expect(CATALOGUE_SOURCES[RACE_DYNAMICS_SOURCE_KEY].initialAuthorization).toMatchObject({ images: false, descriptions: false });
  });
  it("keeps Red Rooster as the default and refuses unknown keys", () => {
    expect(getSourceDef().key).toBe("red-rooster-performance");
    expect(isSourceKey("../../.env")).toBe(false);
    expect(() => getSourceDef("constructor")).toThrow();
  });
});

describe("FuelX compatibility answers", () => {
  const e = (o: Partial<FuelxEntry>): FuelxEntry => ({
    id: Math.random().toString(36),
    line: "FUELX_LITE",
    maker: { name: "Royal Enfield", slug: "royal-enfield" },
    model: "Bear 650",
    modelKey: "bear-650",
    configuration: null,
    yearLabel: "2024–2025",
    years: [2024, 2025],
    state: "verified",
    listing: { name: "x", href: null, price: null },
    ...o,
  });
  const ask = (rows: FuelxEntry[], year: number | null, config: string | null = "standard") => resolveLine(rows, "FUELX_LITE", { year, config }).state;

  it("uses the three agreed labels", () => {
    expect(Object.values(COMPAT_LABEL)).toEqual(["Officially verified compatible", "Compatibility needs confirmation", "Not currently supported"]);
  });
  it("confirms only an exact verified match", () => {
    expect(ask([e({})], 2025)).toBe("verified");
    expect(ask([e({})], 2026)).toBe("unsupported");
    expect(ask([e({ state: "confirm" })], 2025)).toBe("confirm");
    expect(ask([e({ state: "unsupported" })], 2025)).toBe("unsupported");
    expect(ask([], 2025)).toBe("unsupported");
  });
  it("asks when the year or the configuration is unknown", () => {
    const three = e({ configuration: "Three O2 Sensor" });
    expect(ask([e({})], null)).toBe("confirm");
    expect(ask([e({}), three], 2025, null)).toBe("confirm");
    expect(ask([three], 2025, null)).toBe("confirm");
    expect(ask([three], 2025, "three-o2-sensor")).toBe("verified");
    expect(ask([three], 2025, "standard")).toBe("confirm");
  });
  it("does not treat a gap year or missing years as covered", () => {
    expect(ask([e({ years: [2016, 2017, 2023] })], 2020)).toBe("unsupported");
    expect(ask([e({ years: [], yearLabel: "Not specified" })], 2020)).toBe("confirm");
  });
  it("never answers one line with another line's record", () => {
    expect(resolveLine([e({ line: "FUELX_PRO_PLUS" })], "FUELX_LITE", { year: 2025, config: "standard" }).state).toBe("unsupported");
  });
  it("drops unknown filter values", () => {
    const rows = [e({}), e({ line: "FUELX_PRO_PLUS", modelKey: "hunter-350", model: "Hunter 350" })];
    const f = parseFuelxFilters({ line: "pro-plus", make: "royal-enfield", model: "nope", year: "1890", price: "free", page: "-2" }, rows);
    expect(f).toMatchObject({ line: "FUELX_PRO_PLUS", make: "royal-enfield", model: "", year: null, price: "", page: 1 });
    expect(filterFuelx(rows, f)).toHaveLength(1);
    expect(fuelxHref(f)).toBe("/brands/race-dynamics/fuelx?line=pro-plus&make=royal-enfield");
    expect(parseFuelxFilters({ line: "powertronic" }, rows).line).toBe("");
  });
});

it("does not fill in years a manual leaves open", () => {
  expect(printedYears({ yearFrom: 2023, yearTo: null })).toEqual([]);
  expect(printedYears({ yearFrom: 2018, yearTo: 2020 })).toEqual([2018, 2019, 2020]);
});