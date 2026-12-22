// The one publish gate for motorcycle-specific listings (a Product linked to a PerformanceFitment), used by the
// PowerTRONIC screens, the general product screens and every importer. No "server-only": the CLI importers need it too.
import { DUPLICATE_REVIEW_FIELD, pairKey, reviewedPairs } from "../../validations/fuelx";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { FAMILY_SKUS, LINES, type ProductLine } from "../../lib/ecu/families";
import { POWERTRONIC } from "../../lib/powertronic/constants";
import { findDuplicateCandidates } from "../../lib/powertronic/years";
import { canPublish } from "./pricing";
import { generationPatch, listingGeneration, listingInput, titleGenerations } from "./powertronic-builders";

type Tx = Prisma.TransactionClient;
type Db = PrismaClient | Tx;

/** Fitment statuses that allow a listing to be published. (Manufacturer confirmation is recorded as status
 * OFFICIALLY_VERIFIED + sourceType MANUFACTURER_CONFIRMATION — there is no separate status.) */
export const PUBLISHABLE_FITMENT_STATUSES = ["OFFICIALLY_VERIFIED"] as const;
/** ECU generation states that allow a PowerTRONIC listing to be published. */
export const PUBLISHABLE_GENERATION_STATUSES = ["V3_VERIFIED", "V4_VERIFIED", "MULTIPLE_VERSIONS"] as const;

export const FAMILY_PRODUCT_BLOCKED = "This hidden product only groups the motorcycle records of its family. Publish the motorcycle-specific listings instead";
export const isFamilySku = (sku: string | null | undefined) => FAMILY_SKUS.includes(sku ?? "");

// ───────────────────────────────────────────── rules (pure)

export type PublishabilityFitment = {
  status: string;
  isActive: boolean;
  generationStatus: string;
  /** default POWERTRONIC; V3 / V4 rules apply to PowerTRONIC only */
  productLine?: ProductLine;
  /** true when the fitment is in a possible-duplicate pair (see findDuplicateCandidateFitmentIds). REQUIRED to
   * publish: when omitted the check fails closed with a "duplicate check not run" reason. */
  isDuplicateCandidate?: boolean;
  /** needed for the title check: "V3" may be part of the motorcycle's own name */
  modelName?: string;
  variant?: string | null;
};
export type PublishabilityListing = { price: number; priceApproved: boolean; name?: string } | null | undefined;

/**
 * Whether a listing may be PUBLISHED. All must hold: fitment officially verified (incl. manufacturer confirmation),
 * listing price approved and > 0, fitment active, fitment not a duplicate candidate. For PowerTRONIC also: ECU
 * generation V3_VERIFIED / V4_VERIFIED / MULTIPLE_VERSIONS, and a title that names no generation the fitment does not
 * prove. Combine with pricing.canPublish() for the generic product checks (images…); getPublishCheck does both.
 */
export function checkListingPublishable(fitment: PublishabilityFitment, listing: PublishabilityListing): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!listing) reasons.push("No listing product — run the listing sync");
  if (!(PUBLISHABLE_FITMENT_STATUSES as readonly string[]).includes(fitment.status)) reasons.push("Fitment is not officially verified or confirmed by the manufacturer");
  if (LINES[fitment.productLine ?? "POWERTRONIC"].hasGeneration) {
    if (!(PUBLISHABLE_GENERATION_STATUSES as readonly string[]).includes(fitment.generationStatus)) reasons.push("ECU generation (V3 / V4) is not verified");
    const proven = listingGeneration(fitment.generationStatus);
    const claimed = listing?.name ? titleGenerations(listing.name, { modelName: fitment.modelName ?? "", variant: fitment.variant ?? null }).filter((g) => g !== proven) : [];
    if (claimed.length) reasons.push(`The title says ${claimed.join(" and ")}, which is not the verified ECU generation — correct the title`);
  }
  if (listing && !listing.priceApproved) reasons.push("Onespot price is not approved");
  if (listing && !(listing.price > 0)) reasons.push("Onespot price is not set");
  if (!fitment.isActive) reasons.push("Fitment is inactive");
  if (fitment.isDuplicateCandidate === undefined) reasons.push("Duplicate check not run — pass isDuplicateCandidate (see findDuplicateCandidateFitmentIds)");
  else if (fitment.isDuplicateCandidate) reasons.push("Fitment is a possible duplicate of another record — resolve it first");
  return { ok: reasons.length === 0, reasons };
}

// ───────────────────────────────────────────── duplicates

export async function familyProductId(db: Db): Promise<string> {
  const p = await db.product.findFirst({ where: { OR: [{ sku: POWERTRONIC.productSku }, { slug: POWERTRONIC.productSlug }] }, select: { id: true } });
  if (!p) throw new Error(`PowerTRONIC family product ${POWERTRONIC.productSku} not found — run the dataset import first`);
  return p.id;
}

/** Possible-duplicate pairs of one product family (same manufacturer + model + variant, overlapping years) that still need
 * a decision: pairs an admin reviewed and kept are left out. */
export async function findOpenDuplicatePairs(db: Db, productId: string, manufacturerId?: string) {
  const rows = await db.performanceFitment.findMany({
    where: { productId, ...(manufacturerId ? { manufacturerId } : {}) },
    select: { id: true, manufacturerId: true, modelName: true, variant: true, years: true, yearLabel: true },
  });
  const pairs = findDuplicateCandidates(rows.map((r) => ({ id: r.id, manufacturer: r.manufacturerId, model: r.modelName, variant: r.variant, years: r.years, yearLabel: r.yearLabel })));
  if (!pairs.length) return pairs;
  const reviews = await db.performanceFitmentChange.findMany({
    where: { field: DUPLICATE_REVIEW_FIELD, fitmentId: { in: [...new Set(pairs.flatMap((p) => p.ids))] } },
    select: { fitmentId: true, newValue: true, createdAt: true },
  });
  const kept = reviewedPairs(reviews);
  return pairs.filter((p) => !kept.has(pairKey(p.ids[0], p.ids[1])));
}

/** Ids of fitments in an open possible-duplicate pair. Without `productId`: the PowerTRONIC family. */
export async function findDuplicateCandidateFitmentIds(db: Db, productId?: string): Promise<Set<string>> {
  const pid = productId ?? (await familyProductId(db));
  return new Set((await findOpenDuplicatePairs(db, pid)).flatMap((p) => p.ids));
}

// ───────────────────────────────────────────── full check against the database

/** What the publish rules look at: the fitment and its listing product. */
export const publishCheckSelect = {
  id: true,
  ref: true,
  productId: true,
  productLine: true,
  modelName: true,
  variant: true,
  yearLabel: true,
  status: true,
  isActive: true,
  generationStatus: true,
  referenceMrp: true,
  manufacturer: { select: { name: true, slug: true } },
  // Family product photos: a listing with a verified V3/V4 generation shows the family's uploaded photos of that
  // generation (selectListingGallery), so those count as the listing's image.
  product: { select: { images: { where: { permission: "UPLOADED" }, select: { ecuGeneration: true } } } },
  listingProduct: {
    select: {
      id: true,
      sku: true,
      name: true,
      specs: true,
      tags: true,
      status: true,
      isActive: true,
      price: true,
      priceApproved: true,
      description: true,
      categoryId: true,
      images: { select: { permission: true } },
      variants: { select: { isActive: true, price: true } },
    },
  },
} satisfies Prisma.PerformanceFitmentSelect;

export type PublishCheckRow = Prisma.PerformanceFitmentGetPayload<{ select: typeof publishCheckSelect }>;
export type PublishCheck = { ok: boolean; reasons: string[] };

/** checkListingPublishable plus pricing.canPublish() (not archived, uploaded image, description, category, variant
 * prices). Identical reasons from both are listed once. */
export function runPublishCheck(row: PublishCheckRow, dups: ReadonlySet<string>): PublishCheck {
  const l = row.listingProduct;
  const reasons = new Set(checkListingPublishable({ ...row, isDuplicateCandidate: dups.has(row.id) }, l).reasons);
  if (l) {
    const gen = LINES[row.productLine].hasGeneration ? listingGeneration(row.generationStatus) : null;
    const hasFamilyPhoto = !!gen && row.product.images.some((i) => i.ecuGeneration === gen);
    // Same rule as the storefront gallery: the listing's own uploaded photos, else the family photos of its verified generation.
    const images = hasFamilyPhoto ? [...l.images, { permission: "UPLOADED" as const }] : l.images;
    for (const m of canPublish({ ...l, images }).missing) reasons.add(m);
    if (row.productLine === "POWERTRONIC" && !hasFamilyPhoto && !l.images.some((i) => i.permission === "UPLOADED")) {
      reasons.add(
        gen
          ? `No uploaded ${gen} PowerTRONIC photo yet — upload one in Images or add a photo to this listing`
          : "The family V3/V4 photos are only used once the ECU generation is verified as V3 or V4 — add a photo to this listing or confirm the generation",
      );
    }
  }
  return { ok: reasons.size === 0, reasons: [...reasons] };
}

/** Publish check for one fitment. */
export async function getPublishCheck(db: Db, fitmentId: string): Promise<PublishCheck> {
  const row = await db.performanceFitment.findUnique({ where: { id: fitmentId }, select: publishCheckSelect });
  if (!row) return { ok: false, reasons: ["Record not found."] };
  return runPublishCheck(row, await findDuplicateCandidateFitmentIds(db, row.productId));
}

// ───────────────────────────────────────────── changing the status

export type WriteNote = { userId: string | null; note: string | null; batchId?: string | null };

/**
 * Publishes, unpublishes or archives one product and keeps its staged catalogue record in step. For a listing
 * (`fitmentId` given) the change is also written to the fitment history. Publishing is not an edit of the content, so
 * onespotEditedAt is left alone. Checks nothing: call getPublishCheck first.
 */
export async function setProductStatus(tx: Tx, p: { id: string; sku: string | null; status: string }, to: "PUBLISHED" | "DRAFT" | "ARCHIVED", fitmentId: string | null, w: WriteNote): Promise<void> {
  const data =
    to === "PUBLISHED" ? { status: to, publishedAt: new Date(), isActive: true } : to === "DRAFT" ? { status: to, publishedAt: null } : { status: to, publishedAt: null, isActive: false };
  await tx.product.update({ where: { id: p.id }, data });
  if (to === "PUBLISHED") await tx.sourceProduct.updateMany({ where: { productId: p.id }, data: { status: "PUBLISHED" } });
  else await tx.sourceProduct.updateMany({ where: { productId: p.id, status: "PUBLISHED" }, data: { status: "IMPORTED" } });
  if (fitmentId && p.status !== to) {
    await tx.performanceFitmentChange.create({ data: { fitmentId, field: "listingStatus", oldValue: p.status, newValue: to, ...w, note: w.note?.slice(0, 1000) ?? null } });
  }
}

export type AutoUnpublished = { id: string; label: string; reason: string };

/**
 * Call inside the transaction that changed these fitments (or their listings), whatever changed them: admin screen, CSV
 * or importer.
 *  1. A generated title follows the verified generation at once (a V4 → V3 correction never leaves "V4" in the title).
 *  2. A PUBLISHED listing that no longer passes the gate goes back to DRAFT, with the reason in its history.
 */
export async function enforcePublishRules(tx: Tx, fitmentIds: string[], w: WriteNote): Promise<AutoUnpublished[]> {
  if (!fitmentIds.length) return [];
  const rows = await tx.performanceFitment.findMany({ where: { id: { in: fitmentIds }, NOT: { listingProductId: null } }, select: publishCheckSelect });
  const dupsOf = new Map<string, Set<string>>(); // per product family: PowerTRONIC and FuelX records never compare
  const out: AutoUnpublished[] = [];
  for (const row of rows) {
    const l = row.listingProduct;
    if (!l) continue;
    if (row.productLine === "POWERTRONIC") {
      const { specs, ...patch } = generationPatch(l, listingInput(row)) ?? {};
      if (specs || patch.name || patch.tags) {
        await tx.product.update({ where: { id: l.id }, data: { ...patch, ...(specs ? { specs } : {}) } });
        if (patch.name) {
          await tx.performanceFitmentChange.create({ data: { fitmentId: row.id, field: "listingProduct", oldValue: `${l.sku}: ${l.name}`, newValue: `${l.sku}: ${patch.name}`, ...w, note: "Title follows the verified ECU generation" } });
          l.name = patch.name;
        }
      }
    }
    if (l.status !== "PUBLISHED") continue;
    let dups = dupsOf.get(row.productId);
    if (!dups) dupsOf.set(row.productId, (dups = await findDuplicateCandidateFitmentIds(tx, row.productId)));
    const check = runPublishCheck(row, dups);
    if (check.ok) continue;
    const reason = check.reasons.join("; ");
    await setProductStatus(tx, l, "DRAFT", row.id, { ...w, note: `Auto-unpublished (${w.note ?? "record changed"}): ${reason}` });
    out.push({ id: row.id, label: `${row.manufacturer.name} ${row.modelName} (${row.yearLabel})`, reason });
  }
  return out;
}

// ───────────────────────────────────────────── refs of records added by hand

/** First ref number used for records created in the admin; the price list (PT-001…) and the official store (PT-1001…) stay below it. */
export const ADMIN_REF_START = 9001;

/** Next free "PT-9xxx" ref. Without a ref a record can never get a listing (its SKU is built from the ref). */
export async function nextAdminRef(tx: Db, productId: string): Promise<string> {
  const rows = await tx.performanceFitment.findMany({ where: { productId, ref: { startsWith: "PT-9" } }, select: { ref: true } });
  const used = rows.map((r) => Number(/^PT-(\d{4})$/.exec(r.ref ?? "")?.[1] ?? 0));
  const next = Math.max(ADMIN_REF_START - 1, ...used) + 1;
  if (next > 9999) throw new Error("No free PT-9xxx reference is left for records added by hand");
  return `PT-${next}`;
}
