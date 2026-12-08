// Race Dynamics PowerTRONIC motorcycle-specific listings + 2026 PDF provenance + official-site matching.
//
// Model: every PerformanceFitment (one motorcycle model / variant / year range from the owner's 2026 PDF) gets ONE
// listing Product ("PowerTRONIC ECU for KTM Duke 390 (2017–2019)"), linked by PerformanceFitment.listingProductId.
// The family product RD-POWERTRONIC-ECU stays the family / image host and is never changed here.
//
// The Onespot selling price, its approval and publishing live ONLY on the listing product (price / priceApproved /
// status). This module never sets or changes them on an existing listing: new listings start DRAFT, price 0,
// unapproved. Listing.sourcePrice is the PDF MRP (reference only — never the selling price).
//
// Used by the admin (Next server code) and the CLI (scripts/powertronic/import.ts, run with --conditions=react-server).
import "server-only";
import type { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { POWERTRONIC } from "../../lib/powertronic/constants";
import { findDuplicateCandidates } from "../../lib/powertronic/years";
import {
  formatZodIssues,
  powertronicMatchingFileSchema,
  powertronicPdfProductsFileSchema,
  type PowertronicMatchingFile,
  type PowertronicPdfProductsFile,
} from "../../validations/powertronic-matching";
import { finishBatch, startBatch, writeLogs, type LogInput } from "./catalogue/logs";

// ───────────────────────────────────────────── constants

export const LISTING_SOURCE_NAME = "Race Dynamics POWERTRONIC Pricelist 2026 (PDF)";
export const LISTING_SKU_PREFIX = "RD-PT-ECU-";
export const LISTING_SLUG_PREFIX = "powertronic-ecu-";
export const LISTING_BASE_TAGS = ["powertronic", "piggyback-ecu", "collection:powertronic"] as const;
export const LISTING_PRODUCT_TYPE = "Motorcycle Piggyback ECU";
export const LISTING_MRP_SPEC_LABEL = "MRP (Race Dynamics 2026 price list)";

/** Fitment statuses that allow a listing to be published. (Manufacturer confirmation is recorded as status
 * OFFICIALLY_VERIFIED + sourceType MANUFACTURER_CONFIRMATION — there is no separate status.) */
export const PUBLISHABLE_FITMENT_STATUSES = ["OFFICIALLY_VERIFIED"] as const;
/** ECU generation states that allow a listing to be published. */
export const PUBLISHABLE_GENERATION_STATUSES = ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS"] as const;

type Db = PrismaClient | Prisma.TransactionClient;
type Spec = { label: string; value: string };

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const str = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.join(" | ") : String(v));

// ───────────────────────────────────────────── pure builders (unit-tested)

export type ListingInput = {
  ref: string | null;
  manufacturerName: string;
  manufacturerSlug: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  generationStatus: string;
  referenceMrp: number | null;
};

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

export function buildListingSpecs(i: ListingInput): Spec[] {
  const gen = listingGeneration(i.generationStatus);
  const specs: Spec[] = [
    { label: "Product type", value: LISTING_PRODUCT_TYPE },
    { label: "Motorcycle", value: listingBikeName(i) },
    { label: "Model years", value: i.yearLabel.trim() },
    {
      label: "ECU generation",
      value: gen ? `PowerTRONIC ${gen}` : i.generationStatus === "MULTIPLE_VERSIONS" ? "More than one version listed — confirmed for your bike before you order" : "To be confirmed",
    },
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
  const shortDescription = `Race Dynamics PowerTRONIC piggyback ECU for the ${bike}${yearsShort}. Our team confirms the exact fitment for your bike before you order.`;
  const description = [
    "Race Dynamics PowerTRONIC is a piggyback ECU that works alongside your motorcycle's original ECU and adds adjustable control over fuel injection and ignition timing. It connects through a wiring harness made for the specific motorcycle, which Race Dynamics describes as plug-and-play with no cutting or splicing.",
    `This listing is for the ${bike}${yearsLong}, as listed in the Race Dynamics 2026 price list. Fitment depends on the exact model, generation and year of your motorcycle, so our team confirms the right unit for your bike before you order. Any MRP shown is Race Dynamics' reference price from that price list, not the Onespot price.`,
    "Race Dynamics states that a higher rev limit is available on select motorcycles only. An optional handlebar map switch and quickshifter can be added. The official PowerTRONIC store states the product is intended for closed-course use and that street use voids Race Dynamics' warranty.",
  ].join("\n\n");
  return { shortDescription, description };
}

function specsEqual(a: unknown, b: Spec[]): boolean {
  if (!Array.isArray(a) || a.length !== b.length) return false;
  return a.every((x, k) => !!x && typeof x === "object" && (x as Spec).label === b[k].label && (x as Spec).value === b[k].value);
}
const arrEqual = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, k) => v === b[k]);

// ───────────────────────────────────────────── publishability (shared with the admin)

export type PublishabilityFitment = {
  status: string;
  isActive: boolean;
  generationStatus: string;
  /** true when the fitment is in a possible-duplicate pair (see findDuplicateCandidateFitmentIds). REQUIRED to
   * publish: when omitted the check fails closed with a "duplicate check not run" reason. */
  isDuplicateCandidate?: boolean;
};
export type PublishabilityListing = { price: number; priceApproved: boolean } | null | undefined;

/**
 * Whether a listing may be PUBLISHED. All must hold: fitment officially verified (incl. manufacturer confirmation),
 * ECU generation V3_VERIFIED / V4_VERIFIED / MULTIPLE_VERSIONS, listing price approved and > 0, fitment active,
 * fitment not a duplicate candidate. Combine with pricing.canPublish() for the generic product checks (images…).
 */
export function checkListingPublishable(fitment: PublishabilityFitment, listing: PublishabilityListing): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!listing) reasons.push("No listing product — run the listing sync");
  if (!(PUBLISHABLE_FITMENT_STATUSES as readonly string[]).includes(fitment.status)) reasons.push("Fitment is not officially verified or confirmed by the manufacturer");
  if (!(PUBLISHABLE_GENERATION_STATUSES as readonly string[]).includes(fitment.generationStatus)) reasons.push("ECU generation (V3 / V4) is not verified");
  if (listing && !listing.priceApproved) reasons.push("Onespot price is not approved");
  if (listing && !(listing.price > 0)) reasons.push("Onespot price is not set");
  if (!fitment.isActive) reasons.push("Fitment is inactive");
  if (fitment.isDuplicateCandidate === undefined) reasons.push("Duplicate check not run — pass isDuplicateCandidate (see findDuplicateCandidateFitmentIds)");
  else if (fitment.isDuplicateCandidate) reasons.push("Fitment is a possible duplicate of another record — resolve it first");
  return { ok: reasons.length === 0, reasons };
}

async function familyProductId(db: Db): Promise<string> {
  const p = await db.product.findFirst({ where: { OR: [{ sku: POWERTRONIC.productSku }, { slug: POWERTRONIC.productSlug }] }, select: { id: true } });
  if (!p) throw new Error(`PowerTRONIC family product ${POWERTRONIC.productSku} not found — run the dataset import first`);
  return p.id;
}

/** Ids of fitments that are in a possible-duplicate pair (same manufacturer + model + variant, overlapping years). */
export async function findDuplicateCandidateFitmentIds(db: Db, productId?: string): Promise<Set<string>> {
  const pid = productId ?? (await familyProductId(db));
  const rows = await db.performanceFitment.findMany({ where: { productId: pid }, select: { id: true, manufacturerId: true, modelName: true, variant: true, years: true, yearLabel: true } });
  const pairs = findDuplicateCandidates(rows.map((r) => ({ id: r.id, manufacturer: r.manufacturerId, model: r.modelName, variant: r.variant, years: r.years, yearLabel: r.yearLabel })));
  return new Set(pairs.flatMap((p) => p.ids));
}

/** Loads one fitment + its listing and runs checkListingPublishable. */
export async function getListingPublishability(db: Db, fitmentId: string): Promise<{ ok: boolean; reasons: string[] }> {
  const f = await db.performanceFitment.findUnique({
    where: { id: fitmentId },
    select: { productId: true, status: true, isActive: true, generationStatus: true, listingProduct: { select: { price: true, priceApproved: true } } },
  });
  if (!f) return { ok: false, reasons: ["Fitment not found"] };
  const dups = await findDuplicateCandidateFitmentIds(db, f.productId);
  return checkListingPublishable({ ...f, isDuplicateCandidate: dups.has(fitmentId) }, f.listingProduct);
}

// ───────────────────────────────────────────── listing sync

export type ListingSyncError = { ref: string | null; error: string };
export type ListingSyncReport = {
  batchId: string | null;
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  skippedEdited: number;
  errors: ListingSyncError[];
  compatibilityCreated: number;
  compatibilityUpdated: number;
  compatibilityRemoved: number;
};

const LISTING_SELECT = {
  id: true,
  sku: true,
  slug: true,
  name: true,
  specs: true,
  tags: true,
  sourceName: true,
  sourcePrice: true,
  sourceCurrency: true,
  onespotEditedAt: true,
  powertronicListing: { select: { id: true } },
  compatibility: { select: { id: true, motorcycleId: true, source: true, yearFrom: true, yearTo: true, notes: true, evidence: true, sourceUrl: true } },
} satisfies Prisma.ProductSelect;
type ListingRow = Prisma.ProductGetPayload<{ select: typeof LISTING_SELECT }>;

type CompatPlan = {
  create: Prisma.CompatibilityUncheckedCreateInput | null;
  update: { id: string; data: Prisma.CompatibilityUncheckedUpdateInput } | null;
  removeIds: string[];
};

function planCompatibility(
  f: { ref: string | null; yearLabel: string; yearFrom: number | null; yearTo: number | null; motorcycleId: string | null; sourceRef: string | null; sourceUrl: string | null },
  listingId: string | null,
  existing: ListingRow["compatibility"],
): CompatPlan {
  const plan: CompatPlan = { create: null, update: null, removeIds: [] };
  for (const c of existing) if (c.source === "IMPORTED" && c.motorcycleId !== f.motorcycleId) plan.removeIds.push(c.id);
  if (!f.motorcycleId) return plan;
  const want = {
    yearFrom: f.yearFrom,
    yearTo: f.yearTo,
    notes: `Race Dynamics PowerTRONIC fitment ${f.ref ?? "(no ref)"} (${f.yearLabel})`,
    evidence: f.sourceRef,
    sourceUrl: f.sourceUrl,
  };
  const row = existing.find((c) => c.motorcycleId === f.motorcycleId);
  if (!row) plan.create = { ...want, verified: false, source: "IMPORTED", motorcycleId: f.motorcycleId, productId: listingId ?? "" };
  else if (row.source === "IMPORTED" && (row.yearFrom !== want.yearFrom || row.yearTo !== want.yearTo || row.notes !== want.notes || row.evidence !== want.evidence || row.sourceUrl !== want.sourceUrl)) {
    plan.update = { id: row.id, data: want };
  }
  return plan;
}

const compatChanges = (p: CompatPlan) => (p.create ? 1 : 0) + (p.update ? 1 : 0) + p.removeIds.length;

/**
 * Idempotently creates / refreshes ONE listing Product per PowerTRONIC fitment and links it (listingProductId).
 * - New listing: DRAFT, price 0, unapproved, not a sample; category Performance Electronics, brand Race Dynamics.
 * - Existing listing with onespotEditedAt: never written (counted as skippedEdited; only the fitment link is repaired).
 * - Existing un-edited listing: only name, specs, tags and sourcePrice are refreshed; price / priceApproved / status,
 *   slug, SKU and descriptions are never changed.
 * - A Compatibility row (source IMPORTED, unverified) mirrors the fitment's Shop-by-Bike motorcycle.
 * - Only products linked to (or created for) a fitment are touched; an SKU already used by an unrelated product is an error.
 */
export async function syncPowertronicListings(db: PrismaClient, opts: { dryRun?: boolean; userId?: string | null } = {}): Promise<ListingSyncReport> {
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const productId = await familyProductId(db);
  const [category, brand] = await Promise.all([
    db.category.findFirst({ where: { OR: [{ slug: POWERTRONIC.categorySlug }, { name: { equals: POWERTRONIC.categoryName, mode: "insensitive" } }] }, select: { id: true } }),
    db.brand.findFirst({ where: { OR: [{ slug: POWERTRONIC.brandSlug }, { name: { equals: POWERTRONIC.brandName, mode: "insensitive" } }] }, select: { id: true } }),
  ]);
  if (!category) throw new Error(`Category "${POWERTRONIC.categoryName}" not found — run the dataset import first`);
  if (!brand) throw new Error(`Brand "${POWERTRONIC.brandName}" not found — run the dataset import first`);

  const fitments = await db.performanceFitment.findMany({
    where: { productId },
    include: { manufacturer: { select: { name: true, slug: true } }, listingProduct: { select: LISTING_SELECT } },
  });
  const refNum = (r: string | null) => Number(/(\d+)$/.exec(r ?? "")?.[1] ?? Number.MAX_SAFE_INTEGER);
  fitments.sort((a, b) => refNum(a.ref) - refNum(b.ref) || a.id.localeCompare(b.id));

  const report: ListingSyncReport = {
    batchId: null,
    dryRun: dry,
    total: fitments.length,
    created: 0,
    updated: 0,
    unchanged: 0,
    skippedEdited: 0,
    errors: [],
    compatibilityCreated: 0,
    compatibilityUpdated: 0,
    compatibilityRemoved: 0,
  };

  // listings that exist by SKU but are not linked (e.g. an interrupted earlier run)
  const wantedSkus = fitments.flatMap((f) => {
    try {
      return [buildListingSku(f.ref)];
    } catch {
      return [];
    }
  });
  const bySku = new Map((await db.product.findMany({ where: { sku: { in: wantedSkus } }, select: LISTING_SELECT })).map((p) => [p.sku, p]));
  const taken = new Set((await db.product.findMany({ where: { slug: { startsWith: LISTING_SLUG_PREFIX } }, select: { slug: true } })).map((p) => p.slug));
  const seenSku = new Set<string>();

  type Plan =
    | { kind: "create"; ref: string | null; fitmentId: string; data: Prisma.ProductUncheckedCreateInput; compat: CompatPlan }
    | { kind: "update"; ref: string | null; fitmentId: string; listing: ListingRow; link: boolean; data: Prisma.ProductUncheckedUpdateInput; fields: string[]; oldName: string; compat: CompatPlan }
    | { kind: "skippedEdited"; ref: string | null; fitmentId: string; listing: ListingRow; link: boolean }
    | { kind: "unchanged"; ref: string | null };
  const plans: Plan[] = [];

  for (const f of fitments) {
    try {
      const input: ListingInput = {
        ref: f.ref,
        manufacturerName: f.manufacturer.name,
        manufacturerSlug: f.manufacturer.slug,
        modelName: f.modelName,
        variant: f.variant,
        yearLabel: f.yearLabel,
        generationStatus: f.generationStatus,
        referenceMrp: f.referenceMrp,
      };
      const sku = buildListingSku(f.ref);
      if (seenSku.has(sku)) throw new Error(`Another fitment already uses ref ${f.ref} (SKU ${sku})`);
      seenSku.add(sku);
      const name = buildListingName(input);
      const specs = buildListingSpecs(input);
      const tags = buildListingTags(input);

      let listing: ListingRow | null = f.listingProduct;
      if (!listing) {
        const orphan = bySku.get(sku);
        if (orphan) {
          if (orphan.sourceName !== LISTING_SOURCE_NAME) throw new Error(`SKU ${sku} is already used by another product (not a PowerTRONIC listing) — not touched`);
          if (orphan.powertronicListing && orphan.powertronicListing.id !== f.id) throw new Error(`Listing ${sku} is linked to another fitment`);
          listing = orphan;
        }
      } else if (listing.sku !== sku) {
        // ref changed after the listing was created: keep the listing's SKU (never renamed), just report it
        report.errors.push({ ref: f.ref, error: `Listing SKU ${listing.sku} no longer matches the ref (expected ${sku}); SKU left unchanged` });
      }

      if (!listing) {
        const slug = buildListingSlug(input, (s) => taken.has(s));
        taken.add(slug);
        const { shortDescription, description } = buildListingDescriptions(input);
        plans.push({
          kind: "create",
          ref: f.ref,
          fitmentId: f.id,
          data: {
            name,
            slug,
            sku,
            shortDescription,
            description,
            price: 0,
            priceApproved: false,
            stock: 0,
            specs,
            features: [],
            tags,
            isFeatured: false,
            isActive: true,
            isSample: false,
            status: "DRAFT",
            categoryId: category.id,
            brandId: brand.id,
            sourceName: LISTING_SOURCE_NAME,
            sourcePrice: f.referenceMrp,
            sourceCurrency: "INR",
            sourceExtractedAt: f.priceExtractedAt,
          },
          compat: planCompatibility(f, null, []),
        });
        continue;
      }

      const link = f.listingProductId !== listing.id;
      if (listing.onespotEditedAt) {
        plans.push({ kind: "skippedEdited", ref: f.ref, fitmentId: f.id, listing, link });
        continue;
      }
      const data: Prisma.ProductUncheckedUpdateInput = {};
      const fields: string[] = [];
      if (listing.name !== name) {
        data.name = name;
        fields.push("name");
      }
      if (!specsEqual(listing.specs, specs)) {
        data.specs = specs;
        fields.push("specs");
      }
      if (!arrEqual(listing.tags, tags)) {
        data.tags = tags;
        fields.push("tags");
      }
      if (listing.sourcePrice !== f.referenceMrp) {
        data.sourcePrice = f.referenceMrp;
        fields.push("sourcePrice");
      }
      if (listing.sourceCurrency !== "INR") {
        data.sourceCurrency = "INR";
        fields.push("sourceCurrency");
      }
      const compat = planCompatibility(f, listing.id, listing.compatibility);
      if (!fields.length && !link && !compatChanges(compat)) {
        plans.push({ kind: "unchanged", ref: f.ref });
        continue;
      }
      plans.push({ kind: "update", ref: f.ref, fitmentId: f.id, listing, link, data, fields, oldName: listing.name, compat });
    } catch (e) {
      report.errors.push({ ref: f.ref, error: errMsg(e) });
    }
  }

  const countCompat = (c: CompatPlan) => {
    if (c.create) report.compatibilityCreated++;
    if (c.update) report.compatibilityUpdated++;
    report.compatibilityRemoved += c.removeIds.length;
  };

  if (dry) {
    for (const p of plans) {
      report[p.kind === "create" ? "created" : p.kind === "update" ? "updated" : p.kind === "skippedEdited" ? "skippedEdited" : "unchanged"]++;
      if (p.kind === "create" || p.kind === "update") countCompat(p.compat);
    }
    return report;
  }

  const batch = await startBatch(db, "POWERTRONIC_LISTINGS", { userId, total: fitments.length, notes: "PowerTRONIC listing sync (one product per fitment)" });
  report.batchId = batch.id;
  const logs: LogInput[] = [];
  const NOTE = "PowerTRONIC listing sync";

  const applyCompat = async (tx: Prisma.TransactionClient, listingId: string, c: CompatPlan) => {
    if (c.removeIds.length) await tx.compatibility.deleteMany({ where: { id: { in: c.removeIds }, productId: listingId, source: "IMPORTED" } });
    if (c.update) await tx.compatibility.update({ where: { id: c.update.id }, data: c.update.data });
    if (c.create) await tx.compatibility.create({ data: { ...c.create, productId: listingId } });
  };

  for (const p of plans) {
    try {
      if (p.kind === "unchanged") {
        report.unchanged++;
        continue;
      }
      if (p.kind === "create") {
        const id = await db.$transaction(async (tx) => {
          const prod = await tx.product.create({ data: p.data, select: { id: true } });
          await tx.performanceFitment.update({ where: { id: p.fitmentId }, data: { listingProductId: prod.id } });
          await applyCompat(tx, prod.id, p.compat);
          await tx.performanceFitmentChange.create({
            data: { fitmentId: p.fitmentId, field: "listingProduct", oldValue: null, newValue: `${p.data.sku}: ${p.data.name}`, note: `${NOTE}: listing created (DRAFT, price 0, unapproved)`, batchId: batch.id, userId },
          });
          return prod.id;
        });
        report.created++;
        countCompat(p.compat);
        logs.push({ action: "LISTING_CREATE", message: `${p.ref} → ${p.data.sku} "${p.data.name}" created (DRAFT)`, data: { fitmentId: p.fitmentId, slug: p.data.slug }, productId: id, userId, batchId: batch.id });
      } else if (p.kind === "update") {
        await db.$transaction(async (tx) => {
          if (p.fields.length) await tx.product.update({ where: { id: p.listing.id }, data: p.data });
          if (p.link) await tx.performanceFitment.update({ where: { id: p.fitmentId }, data: { listingProductId: p.listing.id } });
          await applyCompat(tx, p.listing.id, p.compat);
          const what = [...(p.link ? ["linked"] : []), ...(p.fields.length ? [`refreshed ${p.fields.join(", ")}`] : []), ...(compatChanges(p.compat) ? ["compatibility"] : [])].join("; ");
          await tx.performanceFitmentChange.create({
            data: {
              fitmentId: p.fitmentId,
              field: "listingProduct",
              oldValue: `${p.listing.sku}: ${p.oldName}`,
              newValue: `${p.listing.sku}: ${(p.data.name as string | undefined) ?? p.oldName}`,
              note: `${NOTE}: ${what}`,
              batchId: batch.id,
              userId,
            },
          });
        });
        report.updated++;
        countCompat(p.compat);
        logs.push({ action: "LISTING_UPDATE", message: `${p.ref} → ${p.listing.sku} updated: ${[...(p.link ? ["link"] : []), ...p.fields].join(", ") || "compatibility"}`, data: { fitmentId: p.fitmentId }, productId: p.listing.id, userId, batchId: batch.id });
      } else {
        if (p.link) {
          await db.$transaction(async (tx) => {
            await tx.performanceFitment.update({ where: { id: p.fitmentId }, data: { listingProductId: p.listing.id } });
            await tx.performanceFitmentChange.create({
              data: { fitmentId: p.fitmentId, field: "listingProduct", oldValue: null, newValue: p.listing.sku, note: `${NOTE}: linked existing admin-edited listing (not modified)`, batchId: batch.id, userId },
            });
          });
        }
        report.skippedEdited++;
        logs.push({ level: "WARN", action: "LISTING_SKIP_EDITED", message: `${p.ref} → ${p.listing.sku} skipped: edited by an admin`, data: { fitmentId: p.fitmentId }, productId: p.listing.id, userId, batchId: batch.id });
      }
    } catch (e) {
      report.errors.push({ ref: p.ref, error: errMsg(e) });
    }
  }
  for (const e of report.errors) logs.push({ level: "ERROR", action: "LISTING_FAILED", message: `${e.ref ?? "?"}: ${e.error}`, data: e, userId, batchId: batch.id });
  logs.push({
    action: "POWERTRONIC_LISTINGS",
    message: `Listing sync: ${report.created} created, ${report.updated} updated, ${report.unchanged} unchanged, ${report.skippedEdited} skipped (edited), ${report.errors.length} errors`,
    data: report,
    productId,
    userId,
    batchId: batch.id,
  });
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, { succeeded: report.created + report.updated + report.unchanged + report.skippedEdited, failed: report.errors.length, total: report.total });
  return report;
}

// ───────────────────────────────────────────── shared for the two data files

type FieldChange = { field: string; oldValue: string | null; newValue: string | null };

function sameVal(a: unknown, b: unknown): boolean {
  if (a instanceof Date || b instanceof Date) return (a instanceof Date ? a.getTime() : a) === (b instanceof Date ? b.getTime() : b);
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  return (a ?? null) === (b ?? null);
}

function parseOrThrow<T>(schema: z.ZodType<T>, file: unknown, what: string): T {
  const r = schema.safeParse(file);
  if (!r.success) throw new Error(`${what} is invalid:\n  ${formatZodIssues(r.error).join("\n  ")}`);
  return r.data;
}

// ───────────────────────────────────────────── 2026 PDF provenance

export type PrintedTextDifference = { ref: string; field: "manufacturer" | "model" | "yearLabel"; printed: string; stored: string };
export type PdfProvenanceReport = {
  batchId: string | null;
  dryRun: boolean;
  total: number;
  updated: number;
  unchanged: number;
  skippedEdited: number;
  /** PDF rows without an existingRef, or whose ref has no fitment */
  unmatched: string[];
  /** PDF MRP differs from the stored referenceMrp — reported, never written */
  mrpMismatches: { ref: string; pdfMrp: number | null; referenceMrp: number | null }[];
  /** printed PDF text vs the stored display fields (modelName [+ variant], yearLabel, manufacturer name) */
  printedTextDifferences: PrintedTextDifference[];
  errors: { ref: string | null; error: string }[];
};

/**
 * Applies data/powertronic-2026-products.json (parsed JSON): sets pdfFile, pdfPage, priceExtractedAt, currency and
 * the exact printed texts (pdfManufacturerText / pdfModelText / pdfYearText) on fitments matched by existingRef.
 * Never changes referenceMrp, modelName or yearLabel: differences are reported (and the printed-text differences of
 * a fitment are written as one "pdfPrintedText" history row when its printed text is first recorded).
 * Admin-edited fitments (onespotEditedAt) are skipped.
 */
export async function applyPowertronicPdfProvenance(db: PrismaClient, file: unknown, opts: { dryRun?: boolean; userId?: string | null } = {}): Promise<PdfProvenanceReport> {
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const data: PowertronicPdfProductsFile = parseOrThrow(powertronicPdfProductsFileSchema, file, "PDF products file");
  const extractedAt = new Date(data.extractedAt);
  const productId = await familyProductId(db);
  const fitments = await db.performanceFitment.findMany({ where: { productId }, include: { manufacturer: { select: { name: true } } } });
  const byRef = new Map(fitments.filter((f) => f.ref).map((f) => [f.ref as string, f]));

  const report: PdfProvenanceReport = { batchId: null, dryRun: dry, total: data.products.length, updated: 0, unchanged: 0, skippedEdited: 0, unmatched: [], mrpMismatches: [], printedTextDifferences: [], errors: [] };
  const work: { id: string; ref: string; data: Prisma.PerformanceFitmentUncheckedUpdateInput; changes: FieldChange[]; diffs: PrintedTextDifference[] }[] = [];
  const seen = new Set<string>();

  data.products.forEach((row, i) => {
    const ref = row.existingRef ?? null;
    if (!ref) {
      report.unmatched.push(`row ${i + 1}: ${row.manufacturer} ${row.model} (${row.yearLabel}) has no existingRef`);
      return;
    }
    if (seen.has(ref)) {
      report.errors.push({ ref, error: "existingRef appears more than once in the file" });
      return;
    }
    seen.add(ref);
    const f = byRef.get(ref);
    if (!f) {
      report.unmatched.push(`${ref}: no fitment with this ref`);
      return;
    }
    const pdfMrp = row.mrp ?? null;
    if (pdfMrp !== f.referenceMrp) report.mrpMismatches.push({ ref, pdfMrp, referenceMrp: f.referenceMrp });

    const storedModel = [f.modelName, f.variant].filter(Boolean).join(" ");
    const diffs: PrintedTextDifference[] = [];
    if (row.manufacturer !== f.manufacturer.name) diffs.push({ ref, field: "manufacturer", printed: row.manufacturer, stored: f.manufacturer.name });
    if (row.model !== storedModel) diffs.push({ ref, field: "model", printed: row.model, stored: storedModel });
    if (row.yearLabel !== f.yearLabel) diffs.push({ ref, field: "yearLabel", printed: row.yearLabel, stored: f.yearLabel });
    report.printedTextDifferences.push(...diffs);

    if (f.onespotEditedAt) {
      report.skippedEdited++;
      return;
    }
    const next = {
      pdfFile: row.sourcePdf ?? data.sourcePdf ?? null,
      pdfPage: row.pdfPage,
      priceExtractedAt: extractedAt,
      currency: row.currency ?? "INR",
      pdfManufacturerText: row.manufacturer,
      pdfModelText: row.model,
      pdfYearText: row.yearLabel,
    };
    const upd: Prisma.PerformanceFitmentUncheckedUpdateInput = {};
    const changes: FieldChange[] = [];
    for (const [k, v] of Object.entries(next) as [keyof typeof next, unknown][]) {
      if (sameVal(f[k], v)) continue;
      (upd as Record<string, unknown>)[k] = v;
      changes.push({ field: k, oldValue: str(f[k]), newValue: str(v) });
    }
    if (!changes.length) {
      report.unchanged++;
      return;
    }
    const textChanged = changes.some((c) => c.field === "pdfManufacturerText" || c.field === "pdfModelText" || c.field === "pdfYearText");
    work.push({ id: f.id, ref, data: upd, changes, diffs: textChanged ? diffs : [] });
  });

  if (dry) {
    report.updated = work.length;
    return report;
  }

  const batch = await startBatch(db, "POWERTRONIC_IMPORT", { userId, total: data.products.length, notes: `PowerTRONIC 2026 PDF provenance (extracted ${data.extractedAt})` });
  report.batchId = batch.id;
  const NOTE = "2026 PDF provenance (data/powertronic-2026-products.json)";
  for (const w of work) {
    try {
      await db.$transaction(async (tx) => {
        await tx.performanceFitment.update({ where: { id: w.id }, data: w.data });
        const rows: Prisma.PerformanceFitmentChangeCreateManyInput[] = w.changes.map((c) => ({ ...c, fitmentId: w.id, note: NOTE, batchId: batch.id, userId }));
        if (w.diffs.length) {
          rows.push({
            fitmentId: w.id,
            field: "pdfPrintedText",
            oldValue: w.diffs.map((d) => `${d.field}: ${d.stored}`).join(" | "),
            newValue: w.diffs.map((d) => `${d.field}: ${d.printed}`).join(" | "),
            note: "Printed PDF text differs from the display fields (old = stored display value, new = as printed). Display fields not changed.",
            batchId: batch.id,
            userId,
          });
        }
        await tx.performanceFitmentChange.createMany({ data: rows });
      });
      report.updated++;
    } catch (e) {
      report.errors.push({ ref: w.ref, error: errMsg(e) });
    }
  }
  const logs: LogInput[] = [
    ...report.mrpMismatches.map((m) => ({ level: "WARN" as const, action: "PDF_MRP_MISMATCH", message: `${m.ref}: PDF MRP ${m.pdfMrp ?? "none"} vs stored ${m.referenceMrp ?? "none"} — not written`, productId, userId, batchId: batch.id })),
    ...report.errors.map((e) => ({ level: "ERROR" as const, action: "PDF_PROVENANCE", message: `${e.ref ?? "?"}: ${e.error}`, productId, userId, batchId: batch.id })),
    {
      action: "PDF_PROVENANCE",
      message: `PDF provenance: ${report.updated} updated, ${report.unchanged} unchanged, ${report.skippedEdited} skipped (edited), ${report.unmatched.length} unmatched, ${report.mrpMismatches.length} MRP mismatches, ${report.printedTextDifferences.length} printed-text differences`,
      data: { ...report, printedTextDifferences: report.printedTextDifferences.length },
      productId,
      userId,
      batchId: batch.id,
    },
  ];
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, { succeeded: report.updated + report.unchanged + report.skippedEdited, failed: report.errors.length, total: report.total });
  return report;
}

// ───────────────────────────────────────────── official-site matching

export type MatchingReport = {
  batchId: string | null;
  dryRun: boolean;
  total: number;
  updated: number;
  unchanged: number;
  skippedEdited: number;
  fieldChanges: number;
  errors: { ref: string | null; error: string }[];
};

/**
 * Applies data/powertronic-2026-matching.json (parsed JSON, validated with powertronicMatchingFileSchema): sets
 * generationStatus, generationSourceUrls, generationNotes, officialProductUrl, mrpVerification, officialMrp,
 * discrepancyNotes, imageMatchStatus and generationCheckedAt. Absent optional keys leave a field unchanged.
 * officialMrp is stored only for DIFFERS_FROM_OFFICIAL. referenceMrp is never changed. Admin-edited rows are skipped.
 * Listing names / specs pick up the new generation on the next syncPowertronicListings run.
 */
export async function applyPowertronicMatching(db: PrismaClient, file: unknown, opts: { dryRun?: boolean; userId?: string | null } = {}): Promise<MatchingReport> {
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const data: PowertronicMatchingFile = parseOrThrow(powertronicMatchingFileSchema, file, "Matching file");
  const checkedAt = data.checkedAt ? new Date(data.checkedAt) : new Date();
  const productId = await familyProductId(db);
  const fitments = await db.performanceFitment.findMany({ where: { productId } });
  const byRef = new Map(fitments.filter((f) => f.ref).map((f) => [f.ref as string, f]));

  const report: MatchingReport = { batchId: null, dryRun: dry, total: data.rows.length, updated: 0, unchanged: 0, skippedEdited: 0, fieldChanges: 0, errors: [] };
  const work: { id: string; ref: string; data: Prisma.PerformanceFitmentUncheckedUpdateInput; changes: FieldChange[] }[] = [];

  for (const row of data.rows) {
    const f = byRef.get(row.ref);
    if (!f) {
      report.errors.push({ ref: row.ref, error: "No fitment with this ref" });
      continue;
    }
    if (f.onespotEditedAt) {
      report.skippedEdited++;
      continue;
    }
    const mrpVerification = row.mrpVerification ?? f.mrpVerification;
    let officialMrp: number | null = row.officialMrp !== undefined ? row.officialMrp : f.officialMrp;
    if (mrpVerification === "DIFFERS_FROM_OFFICIAL") {
      if (officialMrp === null) {
        report.errors.push({ ref: row.ref, error: "DIFFERS_FROM_OFFICIAL without an officialMrp" });
        continue;
      }
      if (officialMrp === f.referenceMrp) {
        report.errors.push({ ref: row.ref, error: `officialMrp ${officialMrp} equals the PDF MRP but the row says DIFFERS_FROM_OFFICIAL` });
        continue;
      }
    } else {
      if (mrpVerification === "MATCHES_OFFICIAL" && officialMrp !== null && officialMrp !== f.referenceMrp) {
        report.errors.push({ ref: row.ref, error: `MATCHES_OFFICIAL but officialMrp ${officialMrp} differs from the PDF MRP ${f.referenceMrp ?? "none"}` });
        continue;
      }
      officialMrp = null; // recorded only when it differs
    }

    const next: Record<string, unknown> = {
      generationStatus: row.generationStatus,
      generationSourceUrls: row.generationSourceUrls,
      mrpVerification,
      officialMrp,
    };
    if (row.generationNotes !== undefined) next.generationNotes = row.generationNotes;
    if (row.officialProductUrl !== undefined) next.officialProductUrl = row.officialProductUrl;
    if (row.discrepancyNotes !== undefined) next.discrepancyNotes = row.discrepancyNotes;
    if (row.imageMatchStatus !== undefined) next.imageMatchStatus = row.imageMatchStatus;

    const upd: Record<string, unknown> = {};
    const changes: FieldChange[] = [];
    for (const [k, v] of Object.entries(next)) {
      const cur = (f as Record<string, unknown>)[k];
      if (sameVal(cur, v)) continue;
      upd[k] = v;
      changes.push({ field: k, oldValue: str(cur), newValue: str(v) });
    }
    if (!changes.length && f.generationCheckedAt) {
      report.unchanged++;
      continue;
    }
    // only record the check time when it actually changes (re-applying the same file must not log "X → X")
    if (!sameVal(f.generationCheckedAt, checkedAt)) {
      upd.generationCheckedAt = checkedAt;
      changes.push({ field: "generationCheckedAt", oldValue: str(f.generationCheckedAt), newValue: str(checkedAt) });
    }
    work.push({ id: f.id, ref: row.ref, data: upd as Prisma.PerformanceFitmentUncheckedUpdateInput, changes });
  }

  if (dry) {
    report.updated = work.length;
    report.fieldChanges = work.reduce((n, w) => n + w.changes.length, 0);
    return report;
  }

  const batch = await startBatch(db, "POWERTRONIC_IMPORT", { userId, total: data.rows.length, notes: `PowerTRONIC official-site matching (checked ${checkedAt.toISOString()})` });
  report.batchId = batch.id;
  const NOTE = "Official-site matching (data/powertronic-2026-matching.json)";
  for (const w of work) {
    try {
      await db.$transaction(async (tx) => {
        await tx.performanceFitment.update({ where: { id: w.id }, data: w.data });
        await tx.performanceFitmentChange.createMany({ data: w.changes.map((c) => ({ ...c, fitmentId: w.id, note: NOTE, batchId: batch.id, userId })) });
      });
      report.updated++;
      report.fieldChanges += w.changes.length;
    } catch (e) {
      report.errors.push({ ref: w.ref, error: errMsg(e) });
    }
  }
  await writeLogs(db, [
    ...report.errors.map((e) => ({ level: "ERROR" as const, action: "OFFICIAL_MATCHING", message: `${e.ref ?? "?"}: ${e.error}`, productId, userId, batchId: batch.id })),
    {
      action: "OFFICIAL_MATCHING",
      message: `Official matching: ${report.updated} updated (${report.fieldChanges} field changes), ${report.unchanged} unchanged, ${report.skippedEdited} skipped (edited), ${report.errors.length} errors`,
      data: report,
      productId,
      userId,
      batchId: batch.id,
    },
  ]);
  await finishBatch(db, batch.id, { succeeded: report.updated + report.unchanged + report.skippedEdited, failed: report.errors.length, total: report.total });
  return report;
}
