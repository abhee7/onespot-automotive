// Text and identity of a PowerTRONIC listing product: name, SKU, slug, specs, tags and copy. Pure, and without
// "server-only", so the admin, the CLI importers and the tests all write the same thing.

// ───────────────────────────────────────────── constants

export const LISTING_SOURCE_NAME = "Race Dynamics POWERTRONIC Pricelist 2026 (PDF)";
/** Listings whose bike comes from the official store instead of the price list. */
export const LISTING_STORE_SOURCE_NAME = "Race Dynamics (powertronicecu.com)";
/** Listings of records an admin added by hand. */
export const LISTING_MANUAL_SOURCE_NAME = "Race Dynamics PowerTRONIC (added by Onespot)";
/** A product with a listing SKU may be adopted by the sync only when it carries one of these. */
export const LISTING_SOURCE_NAMES: readonly string[] = [LISTING_SOURCE_NAME, LISTING_STORE_SOURCE_NAME, LISTING_MANUAL_SOURCE_NAME];
export const LISTING_SKU_PREFIX = "RD-PT-ECU-";
export const LISTING_SLUG_PREFIX = "powertronic-ecu-";
export const LISTING_BASE_TAGS = ["powertronic", "piggyback-ecu", "collection:powertronic"] as const;
export const LISTING_PRODUCT_TYPE = "Motorcycle Piggyback ECU";
export const LISTING_MRP_SPEC_LABEL = "MRP (Race Dynamics 2026 price list)";

export type ListingSpec = { label: string; value: string };

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

// ───────────────────────────────────────────── pure builders (unit-tested)

export type ListingInput = {
  ref: string | null;
  manufacturerName: string;
  manufacturerSlug: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  generationStatus: string;
  /** MRP printed in the 2026 price list; null when the bike is not priced there */
  referenceMrp: number | null;
  /** price on the official store */
  officialMrp?: number | null;
  /** PerformanceFitment.sourceType and pdfFile; they decide what the copy may say about the source */
  sourceType?: string | null;
  pdfFile?: string | null;
};

/** Where Onespot learned about the bike. Only PRICE_LIST listings may mention the 2026 price list. */
export type ListingOrigin = "PRICE_LIST" | "OFFICIAL_STORE" | "MANUAL";

export function listingOrigin(i: Pick<ListingInput, "referenceMrp" | "sourceType" | "pdfFile">): ListingOrigin {
  if (i.referenceMrp != null || i.pdfFile || !i.sourceType || i.sourceType === "SOURCE_DOCUMENT") return "PRICE_LIST";
  return i.sourceType === "OFFICIAL_WEBSITE" ? "OFFICIAL_STORE" : "MANUAL";
}

export function listingSourceName(i: Pick<ListingInput, "referenceMrp" | "sourceType" | "pdfFile">): string {
  return { PRICE_LIST: LISTING_SOURCE_NAME, OFFICIAL_STORE: LISTING_STORE_SOURCE_NAME, MANUAL: LISTING_MANUAL_SOURCE_NAME }[listingOrigin(i)];
}

/** Product.sourcePrice of a listing: the printed MRP, otherwise the official store price. Reference only, never the selling price. */
export function listingSourcePrice(i: Pick<ListingInput, "referenceMrp" | "officialMrp">): number | null {
  return i.referenceMrp ?? i.officialMrp ?? null;
}

/** The builder input for a stored fitment. */
export function listingInput(f: Omit<ListingInput, "manufacturerName" | "manufacturerSlug"> & { manufacturer: { name: string; slug: string } }): ListingInput {
  return {
    ref: f.ref,
    manufacturerName: f.manufacturer.name,
    manufacturerSlug: f.manufacturer.slug,
    modelName: f.modelName,
    variant: f.variant,
    yearLabel: f.yearLabel,
    generationStatus: f.generationStatus,
    referenceMrp: f.referenceMrp,
    officialMrp: f.officialMrp,
    sourceType: f.sourceType,
    pdfFile: f.pdfFile,
  };
}

const NOT_SPECIFIED_RE = /^(not specified|n\/?a|-|—|–|all)?$/i;

/** True when the stored year label means "no years given" (e.g. "Not specified"). */
export function isYearNotSpecified(yearLabel: string): boolean {
  return NOT_SPECIFIED_RE.test(yearLabel.trim());
}

/** "V3" / "V4" only for a verified single generation; null otherwise (MULTIPLE_VERSIONS included). */
export function listingGeneration(generationStatus: string): "V3" | "V4" | null {
  return generationStatus === "V3_VERIFIED" ? "V3" : generationStatus === "V4_VERIFIED" ? "V4" : null;
}

/** "<Manufacturer> <Model>[ <Variant>]" */
export function listingBikeName(i: Pick<ListingInput, "manufacturerName" | "modelName" | "variant">): string {
  return [i.manufacturerName, i.modelName, i.variant].map((s) => (s ?? "").trim()).filter(Boolean).join(" ");
}

/**
 * "PowerTRONIC ECU for <Manufacturer> <Model>[ <Variant>] (<yearLabel>)" — the year label exactly as stored.
 * "(year not specified)" when the label is "Not specified"; "PowerTRONIC V3/V4 ECU" only for a verified generation.
 */
export function buildListingName(i: Pick<ListingInput, "manufacturerName" | "modelName" | "variant" | "yearLabel" | "generationStatus">): string {
  const gen = listingGeneration(i.generationStatus);
  const head = gen ? `PowerTRONIC ${gen} ECU` : "PowerTRONIC ECU";
  const years = isYearNotSpecified(i.yearLabel) ? "(year not specified)" : `(${i.yearLabel.trim()})`;
  return `${head} for ${listingBikeName(i)} ${years}`;
}

/** The three names the sync can give a bike. A listing that still carries one of them was never renamed by an admin. */
export function isGeneratedListingName(name: string, i: Parameters<typeof buildListingName>[0]): boolean {
  return ["V3_VERIFIED", "V4_VERIFIED", ""].some((generationStatus) => buildListingName({ ...i, generationStatus }) === name);
}

/**
 * ECU generations a title claims. The bike's own name is removed first, because "V3" in "Yamaha R15 V3" is the
 * motorcycle version, not the ECU.
 */
export function titleGenerations(title: string, bike: Pick<ListingInput, "modelName" | "variant">): ("V3" | "V4")[] {
  let rest = title.toLowerCase();
  for (const part of [bike.modelName, bike.variant]) if (part?.trim()) rest = rest.split(part.trim().toLowerCase()).join(" ");
  return (["V3", "V4"] as const).filter((g) => new RegExp(`\\bv[\\s-]?${g[1]}\\b`).test(rest));
}

/** "PT-042" → "042". Throws when the ref is missing or not a PT-number. */
export function refNumber(ref: string | null | undefined): string {
  const m = /^PT-(\d{1,4})$/i.exec((ref ?? "").trim());
  if (!m) throw new Error(`Fitment ref "${ref ?? ""}" is not a PT-number; cannot build the listing SKU`);
  return m[1];
}

/** "PT-042" → "RD-PT-ECU-042" */
export function buildListingSku(ref: string | null | undefined): string {
  return `${LISTING_SKU_PREFIX}${refNumber(ref)}`;
}

/** URL-safe slug part: lower case, accents removed, "&" → "and", en/em dashes → "-". */
export function slugPart(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[–—]/g, "-")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** powertronic-ecu-<manufacturer>-<model>[-<variant>]-<years> (years "year-not-specified" when not given). */
export function buildListingBaseSlug(i: Pick<ListingInput, "manufacturerSlug" | "modelName" | "variant" | "yearLabel">): string {
  const years = isYearNotSpecified(i.yearLabel) ? "year-not-specified" : slugPart(i.yearLabel);
  return [LISTING_SLUG_PREFIX.replace(/-$/, ""), slugPart(i.manufacturerSlug), slugPart(i.modelName), i.variant ? slugPart(i.variant) : "", years].filter(Boolean).join("-");
}

/** Unique slug: the base slug, or base + "-<ref number>" on a collision (then base + "-pt-<ref number>"). */
export function buildListingSlug(i: Pick<ListingInput, "ref" | "manufacturerSlug" | "modelName" | "variant" | "yearLabel">, isTaken: (slug: string) => boolean): string {
  const base = buildListingBaseSlug(i);
  const n = refNumber(i.ref);
  for (const candidate of [base, `${base}-${n}`, `${base}-pt-${n}`]) if (!isTaken(candidate)) return candidate;
  throw new Error(`No free slug for ${i.ref} (tried ${base} and ref suffixes)`);
}

const GENERATION_SPEC = "ECU generation";

function generationSpecValue(generationStatus: string): string {
  const gen = listingGeneration(generationStatus);
  return gen ? `PowerTRONIC ${gen}` : generationStatus === "MULTIPLE_VERSIONS" ? "More than one version listed — confirmed for your bike before you order" : "To be confirmed";
}

/** The official store price is never shown as an MRP, so store-only bikes have no MRP row. */
export function buildListingSpecs(i: ListingInput): ListingSpec[] {
  const specs: ListingSpec[] = [
    { label: "Product type", value: LISTING_PRODUCT_TYPE },
    { label: "Motorcycle", value: listingBikeName(i) },
    { label: "Model years", value: i.yearLabel.trim() },
    { label: GENERATION_SPEC, value: generationSpecValue(i.generationStatus) },
  ];
  if (i.referenceMrp !== null && i.referenceMrp !== undefined) specs.push({ label: LISTING_MRP_SPEC_LABEL, value: inr(i.referenceMrp) });
  return specs;
}

export function buildListingTags(i: Pick<ListingInput, "generationStatus">): string[] {
  const gen = listingGeneration(i.generationStatus);
  return [...LISTING_BASE_TAGS, ...(gen ? [`powertronic-${gen.toLowerCase()}`] : [])];
}

/** Factual, generation-neutral copy (descriptions are written once, at creation). No dealership claim. */
export function buildListingDescriptions(i: ListingInput): { shortDescription: string; description: string } {
  const bike = listingBikeName(i);
  const yearsShort = isYearNotSpecified(i.yearLabel) ? " (year not specified)" : ` (${i.yearLabel.trim()})`;
  const yearsLong = isYearNotSpecified(i.yearLabel) ? ", model year not specified" : ` (${i.yearLabel.trim()})`;
  const shortDescription = `Race Dynamics PowerTRONIC piggyback ECU for the ${bike}${yearsShort}. Our team confirms the exact fitment for your bike before we supply it.`;
  const origin = { PRICE_LIST: ", as listed in the Race Dynamics 2026 price list", OFFICIAL_STORE: ", as listed on the official PowerTRONIC store", MANUAL: "" }[listingOrigin(i)];
  const mrpNote = listingOrigin(i) === "PRICE_LIST" ? " Any MRP shown is Race Dynamics' reference price from that price list, not the Onespot price." : "";
  const description = [
    "Race Dynamics PowerTRONIC is a piggyback ECU that works alongside your motorcycle's original ECU and adds adjustable control over fuel injection and ignition timing. It connects through a wiring harness made for the specific motorcycle, which Race Dynamics describes as plug-and-play with no cutting or splicing.",
    `This listing is for the ${bike}${yearsLong}${origin}. Fitment depends on the exact model, generation and year of your motorcycle, so our team confirms the right unit for your bike before we supply it.${mrpNote}`,
    "Race Dynamics states that a higher rev limit is available on select motorcycles only. An optional handlebar map switch and quickshifter can be added. The official PowerTRONIC store states the product is intended for closed-course use and that street use voids Race Dynamics' warranty.",
  ].join("\n\n");
  return { shortDescription, description };
}

export function specsEqual(a: unknown, b: ListingSpec[]): boolean {
  if (!Array.isArray(a) || a.length !== b.length) return false;
  return a.every((x, k) => !!x && typeof x === "object" && (x as ListingSpec).label === b[k].label && (x as ListingSpec).value === b[k].value);
}
export const arrEqual = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, k) => v === b[k]);

export type GenerationPatch = { name?: string; specs?: ListingSpec[]; tags?: string[] };

/**
 * What must change when the verified generation changed and the listing still has its generated name: the name, the
 * "ECU generation" row and the V3 / V4 tag. Everything else an admin may have written stays. Null when nothing
 * changes or when an admin gave the listing a name of their own.
 */
export function generationPatch(listing: { name: string; specs: unknown; tags: string[] }, i: ListingInput): GenerationPatch | null {
  if (!isGeneratedListingName(listing.name, i)) return null;
  const patch: GenerationPatch = {};
  const name = buildListingName(i);
  if (listing.name !== name) patch.name = name;

  const generated = ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS", ""].map(generationSpecValue);
  const want = generationSpecValue(i.generationStatus);
  const specs = (Array.isArray(listing.specs) ? listing.specs : []) as ListingSpec[];
  if (specs.some((s) => s?.label === GENERATION_SPEC && s.value !== want && generated.includes(s.value))) {
    patch.specs = specs.map((s) => (s?.label === GENERATION_SPEC && generated.includes(s.value) ? { ...s, value: want } : s));
  }

  const gen = listingGeneration(i.generationStatus);
  const tags = listing.tags.filter((t) => !/^powertronic-v[34]$/.test(t) || t === `powertronic-${gen?.toLowerCase()}`);
  if (gen && !tags.includes(`powertronic-${gen.toLowerCase()}`)) tags.push(`powertronic-${gen.toLowerCase()}`);
  if (!arrEqual(tags, listing.tags)) patch.tags = tags;
  return Object.keys(patch).length ? patch : null;
}
