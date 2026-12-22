import { describe, expect, it } from "vitest";
import { ECU_CATEGORY } from "@/lib/ecu/families";
import {
  FITMENT_STATUSES,
  GENERATION_STATUSES,
  GENERATION_TBC,
  MRP_LABEL,
  POWERTRONIC,
  customerFitmentView,
  customerGeneration,
  customerMrp,
  customerPrice,
  generationLabel,
  generationNeutralSpecs,
  isListingPublic,
  selectListingGallery,
  type ListingState,
} from "@/lib/powertronic/constants";
import {
  EMPTY_FILTERS,
  collectionHref,
  countRecords,
  filterCollection,
  parseCollectionFilters,
  yearOptions,
} from "@/components/powertronic/collection";
import { installationEnquiryHref, listingWhatsAppMessage } from "@/components/powertronic/shared";
import type { CustomerFitment, PowertronicManufacturer } from "@/services/powertronic";
import { isAllowedImageUrl } from "@/validations/admin";

const listing = (over: Partial<ListingState> = {}): ListingState => ({
  status: "PUBLISHED",
  isActive: true,
  priceApproved: true,
  price: 24990,
  ...over,
});

describe("listing price and publish state", () => {
  it("shows the price only for a PUBLISHED, active listing with an approved price above 0", () => {
    expect(customerPrice(listing())).toBe(24990);
    expect(isListingPublic(listing())).toBe(true);
  });
  it.each([
    ["DRAFT", { status: "DRAFT" }],
    ["NEEDS_REVIEW", { status: "NEEDS_REVIEW" }],
    ["ARCHIVED", { status: "ARCHIVED" }],
    ["not approved", { priceApproved: false }],
    ["price 0", { price: 0 }],
    ["negative price", { price: -5 }],
    ["inactive", { isActive: false }],
  ] as const)("Price on request when %s", (_, over) => {
    expect(customerPrice(listing(over))).toBeNull();
    expect(isListingPublic(listing(over))).toBe(false);
  });
  it("Price on request when there is no listing product", () => {
    expect(customerPrice(null)).toBeNull();
    expect(customerPrice(undefined)).toBeNull();
    expect(isListingPublic(null)).toBe(false);
  });
});

describe("PDF reference MRP", () => {
  it("shows the PDF MRP when it is PDF-only or matches the official site", () => {
    expect(customerMrp({ referenceMrp: 21500, mrpVerification: "PDF_ONLY" })).toBe(21500);
    expect(customerMrp({ referenceMrp: 21500, mrpVerification: "MATCHES_OFFICIAL" })).toBe(21500);
  });
  it("hides the MRP entirely when it differs from the official site", () => {
    expect(customerMrp({ referenceMrp: 21500, mrpVerification: "DIFFERS_FROM_OFFICIAL" })).toBeNull();
  });
  it("hides missing or non-positive MRPs", () => {
    expect(customerMrp({ referenceMrp: null, mrpVerification: "PDF_ONLY" })).toBeNull();
    expect(customerMrp({ referenceMrp: 0, mrpVerification: "MATCHES_OFFICIAL" })).toBeNull();
  });
  it("is labelled as the Race Dynamics 2026 price list", () => {
    expect(MRP_LABEL).toBe("MRP (Race Dynamics 2026 price list)");
  });
});

describe("ECU generation visibility", () => {
  it("names only verified generations", () => {
    expect(customerGeneration("V3_VERIFIED")).toBe("V3");
    expect(customerGeneration("V4_VERIFIED")).toBe("V4");
  });
  it.each(GENERATION_STATUSES.filter((s) => !s.endsWith("_VERIFIED")))("%s is To be confirmed", (s) => {
    expect(customerGeneration(s)).toBeNull();
    expect(generationLabel(customerGeneration(s))).toBe(GENERATION_TBC);
  });
  it("labels verified generations", () => {
    expect(generationLabel("V3")).toBe("PowerTRONIC V3");
    expect(generationLabel("V4")).toBe("PowerTRONIC V4");
    expect(customerGeneration(null)).toBeNull();
  });
  it("drops spec rows that name a generation (no V4 claim on a V3 listing)", () => {
    const specs = [
      { label: "Product", value: "PowerTRONIC V4" },
      { label: "ECU generation", value: "V3" },
      { label: "Pre-loaded maps", value: "Two — Race and Race+" },
      { label: "Type", value: "Piggyback ECU" },
    ];
    expect(generationNeutralSpecs(specs).map((s) => s.label)).toEqual(["Pre-loaded maps", "Type"]);
  });
  it("keeps the motorcycle row when V3 is part of the bike's own name", () => {
    const specs = [
      { label: "Motorcycle", value: "Yamaha R15 V3" },
      { label: "Model", value: "PowerTRONIC V4" },
      { label: "Model years", value: "2018–2021" },
    ];
    expect(generationNeutralSpecs(specs).map((s) => s.value)).toEqual(["Yamaha R15 V3", "2018–2021"]);
  });
});

describe("compatibility status", () => {
  it("only officially verified fitments read Compatible", () => {
    for (const status of FITMENT_STATUSES) {
      const v = customerFitmentView({ status, isActive: true });
      expect(v.label === "Officially verified compatible").toBe(status === "OFFICIALLY_VERIFIED");
    }
    expect(customerFitmentView({ status: "OFFICIALLY_VERIFIED", isActive: false }).visible).toBe(false);
  });
  it("a listed bike whose ECU generation still needs confirmation is to be confirmed, not compatible", () => {
    const f = { status: "OFFICIALLY_VERIFIED", isActive: true } as const;
    expect(customerFitmentView({ ...f, generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION" })).toMatchObject({ label: "Compatibility needs confirmation", confirmed: false, available: true, tone: "pending" });
    for (const generationStatus of ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS"]) expect(customerFitmentView({ ...f, generationStatus }).label).toBe("Officially verified compatible");
    // FuelX has no generations
    expect(customerFitmentView({ ...f, generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION", productLine: "FUELX_LITE" }).label).toBe("Officially verified compatible");
    expect(customerFitmentView({ ...f, status: "DISCONTINUED", generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION" }).available).toBe(false);
  });
  it("uses the same category as the product families", () => {
    expect([POWERTRONIC.categoryName, POWERTRONIC.categorySlug]).toEqual([ECU_CATEGORY.name, ECU_CATEGORY.slug]);
  });
  it("keeps the exact not-found message", () => {
    expect(POWERTRONIC.notFoundMessage).toBe("Can't find your motorcycle? Contact Onespot Automotive for compatibility assistance.");
  });
});

describe("listing gallery fallback", () => {
  const img = (url: string, permission = "UPLOADED", ecuGeneration: string | null = null) => ({ url, alt: url, permission, ecuGeneration });
  const family = [
    img("https://res.cloudinary.com/pcacozen/image/upload/v3-a.jpg", "UPLOADED", "V3"),
    img("https://res.cloudinary.com/pcacozen/image/upload/v4-a.jpg", "UPLOADED", "V4"),
    img("https://res.cloudinary.com/pcacozen/image/upload/generic.jpg", "UPLOADED", null),
    img("https://res.cloudinary.com/pcacozen/image/upload/v3-pending.jpg", "AWAITING_PERMISSION", "V3"),
    img("https://racedynamics.com/v3-hotlink.jpg", "UPLOADED", "V3"),
  ];
  const pick = (own: ReturnType<typeof img>[], generation: "V3" | "V4" | null) =>
    selectListingGallery({ own, family, generation, isAllowedUrl: isAllowedImageUrl });

  it("prefers the listing's own UPLOADED images", () => {
    const r = pick([img("https://res.cloudinary.com/pcacozen/image/upload/own.jpg"), img("https://res.cloudinary.com/pcacozen/image/upload/own-src.jpg", "SOURCE_REFERENCE")], "V3");
    expect(r.source).toBe("own");
    expect(r.images.map((i) => i.url)).toEqual(["https://res.cloudinary.com/pcacozen/image/upload/own.jpg"]);
  });
  it("falls back to family images of the same verified generation only", () => {
    const v3 = pick([], "V3");
    expect(v3.source).toBe("family");
    expect(v3.images.map((i) => i.url)).toEqual(["https://res.cloudinary.com/pcacozen/image/upload/v3-a.jpg"]);
    const v4 = pick([], "V4");
    expect(v4.images.map((i) => i.url)).toEqual(["https://res.cloudinary.com/pcacozen/image/upload/v4-a.jpg"]);
  });
  it("never shows V4 photos for a V3 bike", () => {
    expect(pick([], "V3").images.some((i) => i.ecuGeneration !== "V3")).toBe(false);
  });
  it("uses no photos when the generation is unverified", () => {
    expect(pick([], null)).toEqual({ images: [], source: "none" });
  });
  it("ignores own images that are not UPLOADED and falls back", () => {
    const r = pick([img("https://res.cloudinary.com/pcacozen/image/upload/own.jpg", "AUTHORIZED")], "V4");
    expect(r.source).toBe("family");
  });
  it("drops third-party URLs even when mis-flagged UPLOADED", () => {
    const r = pick([img("https://racedynamics.com/own.jpg")], "V3");
    expect(r.images.every((i) => isAllowedImageUrl(i.url))).toBe(true);
    expect(r.images.map((i) => i.url)).not.toContain("https://racedynamics.com/v3-hotlink.jpg");
  });
});

// ───────────────────────── collection filters

const rec = (id: string, over: Partial<CustomerFitment> = {}): CustomerFitment => ({
  id,
  modelName: "Duke 390",
  variant: null,
  yearLabel: "2017–2019",
  years: [2017, 2018, 2019],
  yearsSpecified: true,
  view: customerFitmentView({ status: "NEEDS_VERIFICATION", isActive: true }),
  generation: null,
  listing: { name: `PowerTRONIC ECU ${id}`, href: null, price: null, image: null },
  price: null,
  mrp: null,
  lastVerifiedAt: null,
  motorcycleSlug: null,
  ...over,
});

const catalog: PowertronicManufacturer[] = [
  {
    name: "KTM",
    slug: "ktm",
    models: [
      {
        name: "Duke 390",
        key: "duke-390",
        records: [
          rec("a", { generation: "V3" }),
          rec("b", { yearLabel: "2020–2023", years: [2020, 2021, 2022, 2023], generation: "V4", listing: { name: "B", href: "/products/b", price: 26000, image: null }, price: 26000 }),
        ],
      },
      { name: "RC 200", key: "rc-200", records: [rec("c", { modelName: "RC 200" })] },
    ],
  },
  { name: "Royal Enfield", slug: "royal-enfield", models: [{ name: "Himalayan", key: "himalayan", records: [rec("d", { years: [], yearsSpecified: false, yearLabel: "Not specified" })] }] },
];

describe("collection filters", () => {
  it("drops unknown values instead of guessing", () => {
    expect(parseCollectionFilters({ make: "honda", model: "x", year: "abcd", gen: "v9", price: "cheap" }, catalog)).toEqual(EMPTY_FILTERS);
    expect(parseCollectionFilters({ make: "ktm", model: "himalayan" }, catalog)).toMatchObject({ make: "ktm", model: "" });
    expect(parseCollectionFilters({ make: "ktm", model: "rc-200", year: "2021" }, catalog).year).toBeNull();
  });
  it("filters by manufacturer, model and year", () => {
    const f = parseCollectionFilters({ make: "ktm", model: "duke-390", year: "2021" }, catalog);
    expect(filterCollection(catalog, f).flatMap((m) => m.models.flatMap((x) => x.records.map((r) => r.id)))).toEqual(["b"]);
    expect(yearOptions(catalog, { make: "ktm", model: "duke-390" })).toEqual([2023, 2022, 2021, 2020, 2019, 2018, 2017]);
  });
  it("filters by verified generation and To be confirmed", () => {
    const ids = (gen: string) => filterCollection(catalog, parseCollectionFilters({ gen }, catalog)).flatMap((m) => m.models.flatMap((x) => x.records.map((r) => r.id)));
    expect(ids("v3")).toEqual(["a"]);
    expect(ids("v4")).toEqual(["b"]);
    expect(ids("tbc")).toEqual(["c", "d"]);
  });
  it("filters by listed price vs price on request", () => {
    const n = (price: string) => countRecords(filterCollection(catalog, parseCollectionFilters({ price }, catalog)));
    expect(n("listed")).toBe(1);
    expect(n("request")).toBe(3);
    expect(countRecords(filterCollection(catalog, EMPTY_FILTERS))).toBe(4);
  });
  it("builds clean, linkable URLs", () => {
    expect(collectionHref()).toBe("/brands/race-dynamics/powertronic");
    expect(collectionHref({ make: "ktm", model: "duke-390", year: 2018, gen: "v3", price: "listed" })).toBe(
      "/brands/race-dynamics/powertronic?make=ktm&model=duke-390&year=2018&gen=v3&price=listed",
    );
    expect(collectionHref({ model: "duke-390" })).toBe("/brands/race-dynamics/powertronic");
  });
});

describe("enquiry helpers", () => {
  it("pre-fills WhatsApp with the listing, bike and verified generation only", () => {
    const msg = listingWhatsAppMessage({ listingName: "PowerTRONIC ECU for KTM Duke 390 (2017–2019)", maker: "KTM", model: "Duke 390", yearLabel: "2017–2019", yearsSpecified: true, year: 2018, generation: null });
    expect(msg).toContain("PowerTRONIC ECU for KTM Duke 390 (2017–2019)");
    expect(msg).toContain("My model year: 2018");
    expect(msg).not.toContain("ECU:");
  });
  it("links the installation enquiry with the bike pre-filled", () => {
    expect(installationEnquiryHref("KTM Duke 390 — 2018")).toBe("/powertronic?bike=KTM+Duke+390+%E2%80%94+2018#installation");
  });
});
