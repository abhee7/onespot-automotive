import "server-only";
// Admin data layer for Catalogue → Race Dynamics → PowerTRONIC (PerformanceFitment + its listing Product).
// Every fitment mutation writes a PerformanceFitmentChange row per changed field; rows are never merged.
// The Onespot price, its approval and the publish state live ONLY on the fitment's listing Product
// (price / priceApproved / status). Listing price changes also write PriceChangeLog rows.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { slugify } from "@/lib/format";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { findDuplicateCandidates, fitmentKey, parseYearLabel } from "@/lib/powertronic/years";
import type {
  BulkActiveInput,
  BulkApproveInput,
  BulkGenerationInput,
  BulkPriceInput,
  BulkPublishInput,
  BulkStatusInput,
  BulkTarget,
  FitmentFilters,
  FitmentInput,
  GenerationInput,
  ListingApprovalInput,
  ListingPriceInput,
  ListingPublishInput,
} from "@/validations/powertronic";
import { BULK_MAX } from "@/validations/powertronic";
import { canPublish, logPriceChanges } from "./pricing";
import { ensurePowertronicCatalog } from "./powertronic-import";
import { checkListingPublishable, findDuplicateCandidateFitmentIds } from "./powertronic-listings";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;
export type Actor = { id: string; role: Role };

export const FITMENT_PAGE_SIZE = 50;
/** Every ImportBatch kind written by the PowerTRONIC pipeline starts with this prefix. */
export const POWERTRONIC_BATCH_PREFIX = "POWERTRONIC_";
const TX_OPTS = { timeout: 120_000, maxWait: 10_000 } as const;

// ─────────────────────────────── Dates (admin date inputs are India dates)

const IST_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

/** Date → "YYYY-MM-DD" (Asia/Kolkata), for <input type="date">. */
export function toDateInput(d: Date | null | undefined): string {
  return d ? IST_DATE.format(d) : "";
}

/** "YYYY-MM-DD" → Date. Today's date becomes "now" (so a fresh verification keeps its time). */
function fromDateInput(s: string, now: Date): Date {
  if (s === toDateInput(now)) return now;
  return new Date(`${s}T12:00:00+05:30`);
}

// ─────────────────────────────── Product

/** Id of the PowerTRONIC ECU family product the fitments belong to (created on demand by the import service). */
export async function findPowertronicProductId(db: Db): Promise<string | null> {
  const p = await db.product.findFirst({ where: { OR: [{ sku: POWERTRONIC.productSku }, { slug: POWERTRONIC.productSlug }] }, select: { id: true } });
  return p?.id ?? null;
}

async function requirePowertronicProductId(db: Db): Promise<string> {
  const found = await findPowertronicProductId(db);
  if (found) return found;
  const { productId } = await ensurePowertronicCatalog(db);
  if (!productId) throw new Error("The PowerTRONIC ECU product could not be created.");
  return productId;
}

// ─────────────────────────────── Duplicates

export type DuplicateRef = { id: string; reason: string };
export type DuplicateMap = Map<string, DuplicateRef[]>;

/** Possible duplicates across all records of the product: same manufacturer + model + variant with overlapping years. */
export async function getDuplicateMap(db: Db, productId: string, manufacturerId?: string): Promise<DuplicateMap> {
  const rows = await db.performanceFitment.findMany({
    where: { productId, ...(manufacturerId ? { manufacturerId } : {}) },
    select: { id: true, modelName: true, variant: true, years: true, yearLabel: true, manufacturerId: true },
  });
  const pairs = findDuplicateCandidates(rows.map((r) => ({ id: r.id, manufacturer: r.manufacturerId, model: r.modelName, variant: r.variant, years: r.years, yearLabel: r.yearLabel })));
  const map: DuplicateMap = new Map();
  for (const p of pairs) {
    const [a, b] = p.ids;
    map.set(a, [...(map.get(a) ?? []), { id: b, reason: p.reason }]);
    map.set(b, [...(map.get(b) ?? []), { id: a, reason: p.reason }]);
  }
  return map;
}

// ─────────────────────────────── List, filters, KPIs

export function buildFitmentWhere(productId: string, f: FitmentFilters, dupIds?: string[]): Prisma.PerformanceFitmentWhereInput {
  const and: Prisma.PerformanceFitmentWhereInput[] = [{ productId }];
  if (f.q) {
    const contains = { contains: f.q, mode: "insensitive" as const };
    and.push({
      OR: [
        { modelName: contains },
        { variant: contains },
        { ref: contains },
        { adminNotes: contains },
        { sourceRef: contains },
        { yearLabel: contains },
        { pdfModelText: contains },
        { manufacturer: { name: contains } },
        { listingProduct: { is: { sku: contains } } },
      ],
    });
  }
  if (f.mfr) and.push({ manufacturerId: f.mfr });
  if (f.status) and.push({ status: f.status });
  if (f.source) and.push({ sourceType: f.source });
  // Onespot price state of the listing product (price 0 = not set)
  if (f.price === "none") and.push({ OR: [{ listingProductId: null }, { listingProduct: { is: { price: { lte: 0 } } } }] });
  if (f.price === "unapproved") and.push({ listingProduct: { is: { price: { gt: 0 }, priceApproved: false } } });
  if (f.price === "approved") and.push({ listingProduct: { is: { priceApproved: true } } });
  if (f.gen) and.push({ generationStatus: f.gen });
  if (f.listing === "published") and.push({ listingProduct: { is: { status: "PUBLISHED" } } });
  if (f.listing === "draft") and.push({ listingProduct: { is: { status: { not: "PUBLISHED" } } } });
  if (f.listing === "none") and.push({ listingProductId: null });
  if (f.mrp) and.push({ mrpVerification: f.mrp });
  if (f.active === "yes") and.push({ isActive: true });
  if (f.active === "no") and.push({ isActive: false });
  if (f.dup === "only") and.push({ id: { in: dupIds ?? [] } });
  return { AND: and };
}

function buildOrderBy(f: FitmentFilters): Prisma.PerformanceFitmentOrderByWithRelationInput[] {
  const dir = f.dir ?? (f.sort === "updated" ? "desc" : "asc");
  const yearAsc = { yearFrom: { sort: "asc" as const, nulls: "last" as const } };
  switch (f.sort) {
    case "model":
      return [{ modelName: dir }, yearAsc, { id: "asc" }];
    case "year":
      return [{ yearFrom: { sort: dir, nulls: "last" } }, { yearTo: { sort: dir, nulls: "last" } }, { modelName: "asc" }, { id: "asc" }];
    case "updated":
      return [{ updatedAt: dir }, { id: "asc" }];
    default:
      return [{ manufacturer: { name: dir } }, { modelName: "asc" }, yearAsc, { id: "asc" }];
  }
}

/** Listing product fields shown in admin lists. */
export const listingSelect = {
  id: true,
  sku: true,
  name: true,
  slug: true,
  status: true,
  price: true,
  priceApproved: true,
  isActive: true,
  publishedAt: true,
} satisfies Prisma.ProductSelect;

const listInclude = {
  manufacturer: { select: { id: true, name: true, slug: true } },
  motorcycle: { select: { id: true, model: true } },
  listingProduct: { select: listingSelect },
} satisfies Prisma.PerformanceFitmentInclude;

export async function listFitments(db: Db, f: FitmentFilters, page: number) {
  const productId = await findPowertronicProductId(db);
  if (!productId) return { productId: null, items: [], dup: new Map() as DuplicateMap, total: 0, page: 1, pageCount: 1 };
  const dup = await getDuplicateMap(db, productId);
  const where = buildFitmentWhere(productId, f, [...dup.keys()]);
  const total = await db.performanceFitment.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / FITMENT_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const items = await db.performanceFitment.findMany({
    where,
    include: listInclude,
    orderBy: buildOrderBy(f),
    skip: (current - 1) * FITMENT_PAGE_SIZE,
    take: FITMENT_PAGE_SIZE,
  });
  return { productId, items, dup, total, page: current, pageCount };
}

/** All records matching the filters (export). Includes manufacturer, linked motorcycle and the listing product. */
export async function listFitmentsForExport(db: Db, f: FitmentFilters) {
  const productId = await findPowertronicProductId(db);
  if (!productId) return [];
  const dup = f.dup === "only" ? await getDuplicateMap(db, productId) : undefined;
  return db.performanceFitment.findMany({
    where: buildFitmentWhere(productId, f, dup ? [...dup.keys()] : undefined),
    include: { manufacturer: true, motorcycle: true, listingProduct: { select: { sku: true, status: true, price: true, priceApproved: true } } },
    orderBy: buildOrderBy(f),
  });
}

export async function getFitmentKpis(db: Db, productId: string | null, dup: DuplicateMap) {
  const empty = { total: 0, manufacturers: 0, verified: 0, pending: 0, unavailable: 0, duplicates: 0, duplicatePairs: 0, awaitingApproval: 0, inactive: 0, published: 0, generationUnconfirmed: 0 };
  if (!productId) return empty;
  const [byStatus, mfrs, awaitingApproval, inactive, published, generationUnconfirmed] = await Promise.all([
    db.performanceFitment.groupBy({ by: ["status"], where: { productId }, _count: { _all: true } }),
    db.performanceFitment.groupBy({ by: ["manufacturerId"], where: { productId } }),
    db.performanceFitment.count({ where: { productId, listingProduct: { is: { price: { gt: 0 }, priceApproved: false } } } }),
    db.performanceFitment.count({ where: { productId, isActive: false } }),
    db.performanceFitment.count({ where: { productId, listingProduct: { is: { status: "PUBLISHED" } } } }),
    db.performanceFitment.count({ where: { productId, generationStatus: { in: ["NEEDS_MANUFACTURER_CONFIRMATION", "NOT_FOUND_ON_OFFICIAL_SITE"] } } }),
  ]);
  const s = (k: string) => byStatus.find((b) => b.status === k)?._count._all ?? 0;
  let pairs = 0;
  for (const v of dup.values()) pairs += v.length;
  return {
    total: byStatus.reduce((n, b) => n + b._count._all, 0),
    manufacturers: mfrs.length,
    verified: s("OFFICIALLY_VERIFIED"),
    pending: s("NEEDS_VERIFICATION") + s("SOURCE_DOCUMENT"),
    unavailable: s("DISCONTINUED") + s("NOT_CURRENTLY_SUPPORTED"),
    duplicates: dup.size,
    duplicatePairs: pairs / 2,
    awaitingApproval,
    inactive,
    published,
    generationUnconfirmed,
  };
}

/** Manufacturers that have PowerTRONIC records (filter options). */
export async function listFitmentManufacturerOptions(db: Db) {
  const productId = await findPowertronicProductId(db);
  if (!productId) return [];
  return db.motorcycleBrand.findMany({
    where: { performanceFitments: { some: { productId } } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

// ─────────────────────────────── Publish rules (Database agent's checkListingPublishable)

/** What the publish rules look at: the fitment's status / generation / active flag and the listing product. */
const publishCheckSelect = {
  id: true,
  productId: true,
  modelName: true,
  yearLabel: true,
  status: true,
  isActive: true,
  generationStatus: true,
  // Family product (RD-POWERTRONIC-ECU) photos: a listing with a verified V3/V4 generation shows the family's
  // uploaded photos of that generation (selectListingGallery), so those count as the listing's image.
  product: { select: { images: { where: { permission: "UPLOADED" }, select: { ecuGeneration: true } } } },
  listingProduct: {
    select: {
      id: true,
      sku: true,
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

type PublishCheckRow = Prisma.PerformanceFitmentGetPayload<{ select: typeof publishCheckSelect }>;
export type PublishCheck = { ok: boolean; reasons: string[] };

/**
 * The publish rule as wired: checkListingPublishable (fitment officially verified — incl. manufacturer confirmation —,
 * generation V3/V4/multiple verified, listing price approved and > 0, fitment active, not a possible duplicate)
 * plus pricing.canPublish() for the generic product checks (not archived, uploaded image, description, category,
 * variant prices). Identical reasons from both are listed once.
 */
function runPublishCheck(row: PublishCheckRow, dups: Set<string>): PublishCheck {
  const l = row.listingProduct;
  const r = checkListingPublishable(
    { status: row.status, isActive: row.isActive, generationStatus: row.generationStatus, isDuplicateCandidate: dups.has(row.id) },
    l ? { price: l.price, priceApproved: l.priceApproved } : null,
  );
  const reasons = new Set(r.reasons);
  if (l) {
    const gen = row.generationStatus === "V4_VERIFIED" ? "V4" : row.generationStatus === "V3_VERIFIED" ? "V3" : null;
    const hasFamilyPhoto = !!gen && row.product.images.some((i) => i.ecuGeneration === gen);
    // Same rule as the storefront gallery: the listing's own uploaded photos, else the family photos of its verified generation.
    const images = hasFamilyPhoto ? [...l.images, { permission: "UPLOADED" as const }] : l.images;
    for (const m of canPublish({ ...l, images }).missing) reasons.add(m);
    if (!hasFamilyPhoto && !l.images.some((i) => i.permission === "UPLOADED")) {
      reasons.add(
        gen
          ? `No uploaded ${gen} PowerTRONIC photo yet — upload one in Images or add a photo to this listing`
          : "The family V3/V4 photos are only used once the ECU generation is verified as V3 or V4 — add a photo to this listing or confirm the generation",
      );
    }
  }
  return { ok: reasons.size === 0, reasons: [...reasons] };
}

/** Publish check for one record (detail page). */
export async function getPublishCheck(db: Db | Tx, fitmentId: string): Promise<PublishCheck> {
  const row = await db.performanceFitment.findUnique({ where: { id: fitmentId }, select: publishCheckSelect });
  if (!row) return { ok: false, reasons: ["Record not found."] };
  return runPublishCheck(row, await findDuplicateCandidateFitmentIds(db, row.productId));
}

export type AutoUnpublished = { id: string; label: string; reason: string };

/**
 * A PUBLISHED listing must keep satisfying the publish rules. After any change to a fitment or its listing, a
 * published listing that no longer passes checkListingPublishable is moved back to DRAFT (and the reason recorded).
 */
async function enforcePublishRules(tx: Tx, fitmentIds: string[], userId: string, note: string): Promise<AutoUnpublished[]> {
  if (!fitmentIds.length) return [];
  const rows = await tx.performanceFitment.findMany({
    where: { id: { in: fitmentIds }, listingProduct: { is: { status: "PUBLISHED" } } },
    select: { ...publishCheckSelect, manufacturer: { select: { name: true } } },
  });
  if (!rows.length) return [];
  const dups = await findDuplicateCandidateFitmentIds(tx, rows[0].productId);
  const out: AutoUnpublished[] = [];
  for (const row of rows) {
    const check = runPublishCheck(row, dups);
    if (check.ok || !row.listingProduct) continue;
    const reason = check.reasons.join("; ");
    await tx.product.update({ where: { id: row.listingProduct.id }, data: { status: "DRAFT", publishedAt: null, onespotEditedAt: new Date() } });
    await writeChanges(tx, row.id, [{ field: "listingStatus", oldValue: "PUBLISHED", newValue: "DRAFT" }], userId, `Auto-unpublished (${note}): ${reason}`.slice(0, 1000));
    out.push({ id: row.id, label: `${row.manufacturer.name} ${row.modelName} (${row.yearLabel})`, reason });
  }
  return out;
}

// ─────────────────────────────── Detail / form

export async function getFitmentDetail(db: Db, id: string) {
  const f = await db.performanceFitment.findUnique({
    where: { id },
    include: {
      manufacturer: { select: { id: true, name: true, slug: true } },
      motorcycle: { select: { id: true, model: true, slug: true } },
      verifiedBy: { select: { name: true } },
      product: { select: { id: true, name: true, sku: true } },
      listingProduct: { select: { ...listingSelect, compareAtPrice: true, onespotEditedAt: true } },
      history: { orderBy: { createdAt: "desc" }, take: 300, include: { user: { select: { name: true } } } },
    },
  });
  if (!f) return null;
  const [dup, publish, priceLog] = await Promise.all([
    getDuplicateMap(db, f.productId, f.manufacturerId),
    getPublishCheck(db, f.id),
    f.listingProductId
      ? db.priceChangeLog.findMany({ where: { productId: f.listingProductId }, orderBy: { createdAt: "desc" }, take: 20, include: { user: { select: { name: true } } } })
      : Promise.resolve([]),
  ]);
  const refs = dup.get(f.id) ?? [];
  const others = refs.length
    ? await db.performanceFitment.findMany({
        where: { id: { in: refs.map((r) => r.id) } },
        select: { id: true, ref: true, modelName: true, variant: true, yearLabel: true, status: true, isActive: true },
      })
    : [];
  const duplicates = refs.flatMap((r) => {
    const o = others.find((x) => x.id === r.id);
    return o ? [{ ...o, reason: r.reason }] : [];
  });
  return { fitment: f, duplicates, publish, priceLog };
}

export function toFitmentFormInput(f: {
  manufacturerId: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  referenceMrp: number | null;
  mrpConfirmedAt: Date | null;
  status: FitmentInput["status"];
  sourceType: FitmentInput["sourceType"];
  sourceRef: string | null;
  sourceUrl: string | null;
  lastVerifiedAt: Date | null;
  adminNotes: string | null;
  isActive: boolean;
  motorcycleId: string | null;
}): FitmentInput {
  return {
    manufacturerId: f.manufacturerId,
    modelName: f.modelName,
    variant: f.variant ?? "",
    yearLabel: f.yearLabel,
    referenceMrp: f.referenceMrp,
    mrpConfirmed: !!f.mrpConfirmedAt,
    status: f.status,
    sourceType: f.sourceType,
    sourceRef: f.sourceRef ?? "",
    sourceUrl: f.sourceUrl ?? "",
    lastVerifiedAt: toDateInput(f.lastVerifiedAt),
    adminNotes: f.adminNotes ?? "",
    isActive: f.isActive,
    motorcycleId: f.motorcycleId ?? "",
    changeNote: "",
  };
}

export async function getFitmentFormOptions(db: Db) {
  const [manufacturers, motorcycles] = await Promise.all([
    db.motorcycleBrand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.motorcycle.findMany({ select: { id: true, model: true, brandId: true, yearFrom: true, yearTo: true, isActive: true }, orderBy: [{ model: "asc" }] }),
  ]);
  return { manufacturers, motorcycles };
}

// ─────────────────────────────── Change log helpers

type ChangeRow = { field: string; oldValue: string | null; newValue: string | null };

const str = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.length ? v.join(" | ") : null;
  return String(v);
};

function diff(field: string, before: unknown, after: unknown, out: ChangeRow[]) {
  const a = str(before);
  const b = str(after);
  if (a !== b) out.push({ field, oldValue: a, newValue: b });
}

async function writeChanges(tx: Tx, fitmentId: string, rows: ChangeRow[], userId: string, note: string | null) {
  if (!rows.length) return;
  await tx.performanceFitmentChange.createMany({ data: rows.map((r) => ({ ...r, note, fitmentId, userId })) });
}

// ─────────────────────────────── Create / update

export type SaveFitmentResult =
  | { ok: true; id: string; changes: number; autoUnpublished: AutoUnpublished[] }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]>; duplicateId?: string };

const DEDUPE_MSG = "A record for this model and year label already exists";
export const PRICE_ADMIN_ONLY = "Only an admin can change the Onespot price, price approval or MRP confirmation.";

export async function saveFitment(db: Db, id: string | null, input: FitmentInput, actor: Actor): Promise<SaveFitmentResult> {
  const isAdmin = actor.role === "ADMIN";
  const productId = await requirePowertronicProductId(db);

  const manufacturer = await db.motorcycleBrand.findUnique({ where: { id: input.manufacturerId }, select: { id: true, name: true, slug: true } });
  if (!manufacturer) return { ok: false, error: "Choose a valid manufacturer.", fieldErrors: { manufacturerId: ["Manufacturer not found"] } };

  let motorcycle: { id: string; model: string } | null = null;
  if (input.motorcycleId) {
    const m = await db.motorcycle.findUnique({ where: { id: input.motorcycleId }, select: { id: true, model: true, brandId: true } });
    if (!m || m.brandId !== manufacturer.id) return { ok: false, error: "The linked motorcycle must belong to the chosen manufacturer.", fieldErrors: { motorcycleId: ["Not a model of this manufacturer"] } };
    motorcycle = { id: m.id, model: m.model };
  }

  let parsed;
  try {
    parsed = parseYearLabel(input.yearLabel);
  } catch (e) {
    return { ok: false, error: "Unreadable year label.", fieldErrors: { yearLabel: [e instanceof Error ? e.message : "Unreadable year label"] } };
  }
  const variant = input.variant || null;
  const dedupeKey = fitmentKey(manufacturer.slug, input.modelName, variant, parsed.label);

  const cur = id
    ? await db.performanceFitment.findUnique({
        where: { id },
        include: { manufacturer: { select: { name: true } }, motorcycle: { select: { model: true } } },
      })
    : null;
  if (id && (!cur || cur.productId !== productId)) return { ok: false, error: "Record not found." };

  const clash = await db.performanceFitment.findFirst({ where: { productId, dedupeKey, ...(id ? { NOT: { id } } : {}) }, select: { id: true } });
  if (clash) return { ok: false, error: DEDUPE_MSG, duplicateId: clash.id, fieldErrors: { yearLabel: [DEDUPE_MSG] } };

  // ── MRP confirmation (ADMIN only). The Onespot price lives on the listing product (separate actions).
  const curMrpConfirmed = !!cur?.mrpConfirmedAt;
  if (!isAdmin && input.mrpConfirmed !== curMrpConfirmed) return { ok: false, error: PRICE_ADMIN_ONLY };
  const now = new Date();
  const mrpChanged = (input.referenceMrp ?? null) !== (cur?.referenceMrp ?? null);
  const mrpConfirmedAt = isAdmin
    ? input.mrpConfirmed
      ? cur?.mrpConfirmedAt && !mrpChanged
        ? cur.mrpConfirmedAt
        : now
      : null
    : mrpChanged
      ? null // a changed MRP is no longer confirmed
      : (cur?.mrpConfirmedAt ?? null);

  // ── verification
  const becameVerified = input.status === "OFFICIALLY_VERIFIED" && cur?.status !== "OFFICIALLY_VERIFIED";
  const curDate = toDateInput(cur?.lastVerifiedAt);
  let lastVerifiedAt: Date | null;
  if (input.lastVerifiedAt === curDate) lastVerifiedAt = becameVerified ? now : (cur?.lastVerifiedAt ?? null);
  else lastVerifiedAt = input.lastVerifiedAt ? fromDateInput(input.lastVerifiedAt, now) : becameVerified ? now : null;
  const reverified = input.status === "OFFICIALLY_VERIFIED" && (becameVerified || lastVerifiedAt?.getTime() !== cur?.lastVerifiedAt?.getTime());
  const verifiedById = reverified ? actor.id : (cur?.verifiedById ?? null);

  const data = {
    modelName: input.modelName,
    variant,
    yearLabel: parsed.label,
    yearFrom: parsed.yearFrom,
    yearTo: parsed.yearTo,
    years: parsed.years,
    referenceMrp: input.referenceMrp,
    mrpConfirmedAt,
    status: input.status,
    sourceType: input.sourceType,
    sourceRef: input.sourceRef || null,
    sourceUrl: input.sourceUrl || null,
    lastVerifiedAt,
    adminNotes: input.adminNotes || null,
    isActive: input.isActive,
    dedupeKey,
    onespotEditedAt: now,
    manufacturerId: manufacturer.id,
    motorcycleId: motorcycle?.id ?? null,
    verifiedById,
  };

  const changes: ChangeRow[] = [];
  if (cur) {
    diff("manufacturer", cur.manufacturer.name, manufacturer.name, changes);
    diff("modelName", cur.modelName, data.modelName, changes);
    diff("variant", cur.variant, data.variant, changes);
    diff("yearLabel", cur.yearLabel, data.yearLabel, changes);
    diff("referenceMrp", cur.referenceMrp, data.referenceMrp, changes);
    diff("mrpConfirmedAt", cur.mrpConfirmedAt, data.mrpConfirmedAt, changes);
    diff("status", cur.status, data.status, changes);
    diff("sourceType", cur.sourceType, data.sourceType, changes);
    diff("sourceRef", cur.sourceRef, data.sourceRef, changes);
    diff("sourceUrl", cur.sourceUrl, data.sourceUrl, changes);
    diff("lastVerifiedAt", cur.lastVerifiedAt, data.lastVerifiedAt, changes);
    diff("adminNotes", cur.adminNotes, data.adminNotes, changes);
    diff("isActive", cur.isActive, data.isActive, changes);
    diff("motorcycle", cur.motorcycle?.model, motorcycle?.model, changes);
    if (!changes.length) return { ok: true, id: cur.id, changes: 0, autoUnpublished: [] };
  }

  const note = input.changeNote || null;
  try {
    const saved = await db.$transaction(async (tx) => {
      if (cur) {
        await tx.performanceFitment.update({ where: { id: cur.id }, data });
        await writeChanges(tx, cur.id, changes, actor.id, note);
        const autoUnpublished = await enforcePublishRules(tx, [cur.id], actor.id, "record edited");
        return { id: cur.id, autoUnpublished };
      }
      const created = await tx.performanceFitment.create({ data: { ...data, productId } });
      await writeChanges(
        tx,
        created.id,
        [{ field: "created", oldValue: null, newValue: `${manufacturer.name} ${data.modelName}${variant ? ` (${variant})` : ""} · ${data.yearLabel} · ${data.status}` }],
        actor.id,
        note ?? "Created in admin",
      );
      return { id: created.id, autoUnpublished: [] };
    }, TX_OPTS);
    return { ok: true, id: saved.id, changes: cur ? changes.length : 1, autoUnpublished: saved.autoUnpublished };
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") {
      const other = await db.performanceFitment.findFirst({ where: { productId, dedupeKey }, select: { id: true } });
      return { ok: false, error: DEDUPE_MSG, duplicateId: other?.id, fieldErrors: { yearLabel: [DEDUPE_MSG] } };
    }
    throw e;
  }
}

// ─────────────────────────────── ECU generation

export type SimpleResult = { ok: true; changes: number; autoUnpublished: AutoUnpublished[] } | { ok: false; error: string };

function generationPlan(
  cur: { generationStatus: string; generationSourceUrls: string[]; generationNotes: string | null; officialProductUrl: string | null },
  next: { generationStatus: GenerationInput["generationStatus"]; sourceUrls: string[]; notes: string; officialProductUrl?: string },
  now: Date,
) {
  const urls = [...new Set(next.sourceUrls.map((u) => u.trim()).filter(Boolean))];
  const data: Prisma.PerformanceFitmentUpdateInput = {
    generationStatus: next.generationStatus,
    generationSourceUrls: urls,
    generationNotes: next.notes || null,
    generationCheckedAt: now,
  };
  const changes: ChangeRow[] = [];
  diff("generationStatus", cur.generationStatus, next.generationStatus, changes);
  diff("generationSourceUrls", cur.generationSourceUrls, urls, changes);
  diff("generationNotes", cur.generationNotes, next.notes || null, changes);
  if (next.officialProductUrl !== undefined) {
    data.officialProductUrl = next.officialProductUrl || null;
    diff("officialProductUrl", cur.officialProductUrl, next.officialProductUrl || null, changes);
  }
  // a re-check with identical evidence still records when it was checked
  if (changes.length) changes.push({ field: "generationCheckedAt", oldValue: null, newValue: now.toISOString() });
  return { data, changes };
}

/** ADMIN + STAFF. Evidence rules are enforced by generationSchema before this is called. */
export async function saveGeneration(db: Db, fitmentId: string, input: GenerationInput, actor: Actor): Promise<SimpleResult> {
  const cur = await db.performanceFitment.findUnique({
    where: { id: fitmentId },
    select: { id: true, generationStatus: true, generationSourceUrls: true, generationNotes: true, officialProductUrl: true },
  });
  if (!cur) return { ok: false, error: "Record not found." };
  const now = new Date();
  const { data, changes } = generationPlan(cur, { generationStatus: input.generationStatus, sourceUrls: input.sourceUrls, notes: input.notes, officialProductUrl: input.officialProductUrl }, now);
  if (!changes.length) return { ok: true, changes: 0, autoUnpublished: [] };
  const autoUnpublished = await db.$transaction(async (tx) => {
    await tx.performanceFitment.update({ where: { id: fitmentId }, data: { ...data, onespotEditedAt: now } });
    await writeChanges(tx, fitmentId, changes, actor.id, input.changeNote || null);
    return enforcePublishRules(tx, [fitmentId], actor.id, "generation changed");
  }, TX_OPTS);
  return { ok: true, changes: changes.length, autoUnpublished };
}

// ─────────────────────────────── Listing product: Onespot price, approval, publishing

const listingRowSelect = {
  id: true,
  modelName: true,
  yearLabel: true,
  manufacturer: { select: { name: true } },
  listingProduct: { select: { id: true, sku: true, price: true, priceApproved: true, status: true } },
} satisfies Prisma.PerformanceFitmentSelect;
type ListingRow = Prisma.PerformanceFitmentGetPayload<{ select: typeof listingRowSelect }>;

const NO_LISTING = "No listing product yet — run “Sync product listings” on the Import & sync page";
const rowLabel = (r: { modelName: string; yearLabel: string; manufacturer: { name: string } }) => `${r.manufacturer.name} ${r.modelName} (${r.yearLabel})`;

/**
 * Writes a new Onespot price / approval to the listing product: PriceChangeLog rows, a fitment history row per
 * changed field, and onespotEditedAt on the product. Returns the number of changed fields.
 */
async function writeListingPrice(tx: Tx, r: ListingRow, next: { price: number; priceApproved: boolean }, actor: Actor, note: string | null): Promise<number> {
  const l = r.listingProduct!;
  if (l.price === next.price && l.priceApproved === next.priceApproved) return 0;
  await logPriceChanges(tx, { productId: l.id, before: { price: l.price, priceApproved: l.priceApproved }, after: next, userId: actor.id, note: note ?? "PowerTRONIC admin" });
  await tx.product.update({ where: { id: l.id }, data: { price: next.price, priceApproved: next.priceApproved, onespotEditedAt: new Date() } });
  const changes: ChangeRow[] = [];
  diff("onespotPrice", l.price > 0 ? l.price : null, next.price > 0 ? next.price : null, changes);
  diff("priceApproved", l.priceApproved, next.priceApproved, changes);
  await writeChanges(tx, r.id, changes, actor.id, `Listing ${l.sku ?? l.id}${note ? `: ${note}` : ""}`);
  return changes.length;
}

/** price null → 0 and unapproved; `approve` approves the new price; otherwise a changed price loses its approval. */
function nextPrice(cur: { price: number; priceApproved: boolean }, price: number | null, approve: boolean) {
  const p = price ?? 0;
  const priceApproved = p <= 0 ? false : approve ? true : p === cur.price ? cur.priceApproved : false;
  return { price: p, priceApproved };
}

function requireAdmin(actor: Actor): { ok: false; error: string } | null {
  return actor.role === "ADMIN" ? null : { ok: false, error: PRICE_ADMIN_ONLY };
}

/** ADMIN only. */
export async function setListingPrice(db: Db, fitmentId: string, input: ListingPriceInput, actor: Actor): Promise<SimpleResult> {
  const denied = requireAdmin(actor);
  if (denied) return denied;
  const r = await db.performanceFitment.findUnique({ where: { id: fitmentId }, select: listingRowSelect });
  if (!r) return { ok: false, error: "Record not found." };
  if (!r.listingProduct) return { ok: false, error: `${NO_LISTING}.` };
  return db.$transaction(async (tx) => {
    const changes = await writeListingPrice(tx, r, nextPrice(r.listingProduct!, input.price, input.approve), actor, input.note || null);
    const autoUnpublished = changes ? await enforcePublishRules(tx, [r.id], actor.id, "price changed") : [];
    return { ok: true as const, changes, autoUnpublished };
  }, TX_OPTS);
}

/** ADMIN only. A price of ₹0 (not set) cannot be approved. */
export async function setListingApproval(db: Db, fitmentId: string, input: ListingApprovalInput, actor: Actor): Promise<SimpleResult> {
  const denied = requireAdmin(actor);
  if (denied) return denied;
  const r = await db.performanceFitment.findUnique({ where: { id: fitmentId }, select: listingRowSelect });
  if (!r) return { ok: false, error: "Record not found." };
  const l = r.listingProduct;
  if (!l) return { ok: false, error: `${NO_LISTING}.` };
  if (input.approved && !(l.price > 0)) return { ok: false, error: "Set an Onespot price before approving it." };
  return db.$transaction(async (tx) => {
    const changes = await writeListingPrice(tx, r, { price: l.price, priceApproved: input.approved }, actor, input.note || null);
    const autoUnpublished = changes ? await enforcePublishRules(tx, [r.id], actor.id, "price unapproved") : [];
    return { ok: true as const, changes, autoUnpublished };
  }, TX_OPTS);
}

export type PublishResult = { ok: true; changed: boolean } | { ok: false; error: string; reasons?: string[] };

async function publishInTx(tx: Tx, fitmentId: string, publish: boolean, actor: Actor, note: string | null, dupCache?: { set?: Set<string> }): Promise<{ skip: string } | { changed: boolean }> {
  const row = await tx.performanceFitment.findUnique({ where: { id: fitmentId }, select: publishCheckSelect });
  if (!row) return { skip: "Record not found" };
  const l = row.listingProduct;
  if (!l) return { skip: NO_LISTING };
  const want = publish ? "PUBLISHED" : "DRAFT";
  if (publish) {
    const cache = dupCache ?? {};
    cache.set ??= await findDuplicateCandidateFitmentIds(tx, row.productId);
    const check = runPublishCheck(row, cache.set);
    if (!check.ok) return { skip: check.reasons.join("; ") || "Not publishable" };
    if (l.status === "PUBLISHED" && l.isActive) return { changed: false };
    await tx.product.update({ where: { id: l.id }, data: { status: "PUBLISHED", publishedAt: new Date(), isActive: true, onespotEditedAt: new Date() } });
  } else {
    if (l.status !== "PUBLISHED") return { changed: false };
    await tx.product.update({ where: { id: l.id }, data: { status: "DRAFT", publishedAt: null, onespotEditedAt: new Date() } });
  }
  if (l.status !== want) await writeChanges(tx, row.id, [{ field: "listingStatus", oldValue: l.status, newValue: want }], actor.id, `Listing ${l.sku ?? l.id}${note ? `: ${note}` : ""}`);
  return { changed: true };
}

/** ADMIN + STAFF (same as product publishing); publishing re-checks checkListingPublishable, which requires an ADMIN-approved price. */
export async function setListingPublished(db: Db, fitmentId: string, input: ListingPublishInput, actor: Actor): Promise<PublishResult> {
  const r = await db.$transaction((tx) => publishInTx(tx, fitmentId, input.publish, actor, input.note || null), TX_OPTS);
  if ("skip" in r) return { ok: false, error: input.publish ? `Cannot publish: ${r.skip}` : r.skip, reasons: r.skip.split("; ") };
  return { ok: true, changed: r.changed };
}

// ─────────────────────────────── Bulk operations

export type BulkSkip = { id: string; label: string; reason: string };
export type BulkResult = { updated: number; unchanged: number; skipped: BulkSkip[]; autoUnpublished: AutoUnpublished[] };
export type BulkTargetResult = { ok: true; ids: string[] } | { ok: false; error: string };

/**
 * Resolves a bulk target to record ids. "All matching" re-runs the list filter on the server and refuses when
 * the number of matching records differs from the count the admin confirmed.
 */
export async function resolveBulkTarget(db: Db, t: BulkTarget): Promise<BulkTargetResult> {
  if (t.ids && t.ids.length) return { ok: true, ids: [...new Set(t.ids)] };
  if (!t.match) return { ok: false, error: "Select at least one record." };
  const productId = await findPowertronicProductId(db);
  if (!productId) return { ok: false, error: "There are no PowerTRONIC records yet." };
  const dup = t.match.filters.dup === "only" ? await getDuplicateMap(db, productId) : undefined;
  const rows = await db.performanceFitment.findMany({
    where: buildFitmentWhere(productId, t.match.filters, dup ? [...dup.keys()] : undefined),
    select: { id: true },
    take: BULK_MAX + 1,
  });
  if (rows.length > BULK_MAX) return { ok: false, error: `More than ${BULK_MAX} records match — narrow the filters.` };
  if (rows.length !== t.match.expected) {
    return { ok: false, error: `The filter now matches ${rows.length} record${rows.length === 1 ? "" : "s"}, not the ${t.match.expected} you confirmed. Nothing was changed — review the list and try again.` };
  }
  return { ok: true, ids: rows.map((r) => r.id) };
}

const bulkSelect = {
  id: true,
  ref: true,
  modelName: true,
  yearLabel: true,
  status: true,
  sourceType: true,
  sourceRef: true,
  sourceUrl: true,
  lastVerifiedAt: true,
  isActive: true,
  generationStatus: true,
  generationSourceUrls: true,
  generationNotes: true,
  officialProductUrl: true,
  manufacturer: { select: { name: true } },
  listingProduct: { select: { id: true, sku: true, price: true, priceApproved: true, status: true } },
} satisfies Prisma.PerformanceFitmentSelect;
type BulkRow = Prisma.PerformanceFitmentGetPayload<{ select: typeof bulkSelect }>;

type RowOutcome = { skip: string } | { changed: boolean };

/** Runs `step` for every record in one transaction; per-row skips are reported, any thrown error rolls back everything. */
async function runBulk(db: Db, ids: string[], actor: Actor, note: string, step: (tx: Tx, r: BulkRow) => Promise<RowOutcome>, enforce = true): Promise<BulkResult> {
  const productId = await findPowertronicProductId(db);
  const result: BulkResult = { updated: 0, unchanged: 0, skipped: [], autoUnpublished: [] };
  if (!productId) return result;
  const rows = await db.performanceFitment.findMany({ where: { id: { in: ids }, productId }, select: bulkSelect });
  await db.$transaction(async (tx) => {
    const touched: string[] = [];
    for (const r of rows) {
      const o = await step(tx, r);
      if ("skip" in o) result.skipped.push({ id: r.id, label: rowLabel(r), reason: o.skip });
      else if (o.changed) {
        result.updated++;
        touched.push(r.id);
      } else result.unchanged++;
    }
    if (enforce) result.autoUnpublished = await enforcePublishRules(tx, touched, actor.id, note);
  }, TX_OPTS);
  for (const missing of ids.filter((i) => !rows.some((r) => r.id === i))) result.skipped.push({ id: missing, label: missing, reason: "Record not found" });
  return result;
}

/** Plain fitment update for one bulk row. */
async function updateFitment(tx: Tx, r: BulkRow, data: Prisma.PerformanceFitmentUpdateInput, changes: ChangeRow[], actor: Actor, note: string): Promise<RowOutcome> {
  if (!changes.length) return { changed: false };
  await tx.performanceFitment.update({ where: { id: r.id }, data: { ...data, onespotEditedAt: new Date() } });
  await writeChanges(tx, r.id, changes, actor.id, note);
  return { changed: true };
}

export async function bulkSetStatus(db: Db, ids: string[], input: BulkStatusInput, actor: Actor): Promise<BulkResult> {
  const now = new Date();
  const verified = input.status === "OFFICIALLY_VERIFIED";
  const note = `Bulk status → ${input.status}${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, ids, actor, note, (tx, r) => {
    const changes: ChangeRow[] = [];
    const data: Prisma.PerformanceFitmentUpdateInput = { status: input.status };
    diff("status", r.status, input.status, changes);
    if (verified) {
      const sourceType = input.proof!;
      data.sourceType = sourceType;
      diff("sourceType", r.sourceType, sourceType, changes);
      if (sourceType === "OFFICIAL_WEBSITE") {
        data.sourceUrl = input.sourceUrl!;
        diff("sourceUrl", r.sourceUrl, input.sourceUrl, changes);
      } else {
        const ref = `Manufacturer confirmation: ${input.note}`;
        data.sourceRef = ref;
        diff("sourceRef", r.sourceRef, ref, changes);
      }
      data.lastVerifiedAt = now;
      data.verifiedBy = { connect: { id: actor.id } };
      diff("lastVerifiedAt", r.lastVerifiedAt, now, changes);
    }
    return updateFitment(tx, r, data, changes, actor, note);
  });
}

/** ADMIN + STAFF. The evidence rule is enforced by bulkGenerationSchema; the URL list replaces each record's list. */
export async function bulkSetGeneration(db: Db, ids: string[], input: BulkGenerationInput, actor: Actor): Promise<BulkResult> {
  const now = new Date();
  const note = `Bulk ECU generation → ${input.generationStatus}`;
  return runBulk(db, ids, actor, note, (tx, r) => {
    const { data, changes } = generationPlan(r, { generationStatus: input.generationStatus, sourceUrls: input.sourceUrls, notes: input.note }, now);
    return updateFitment(tx, r, data, changes, actor, note);
  });
}

/** ADMIN only. Writes the listing product price; a changed price loses its approval unless `approve` is set. */
export async function bulkSetPrice(db: Db, ids: string[], input: BulkPriceInput, actor: Actor): Promise<BulkResult> {
  if (actor.role !== "ADMIN") throw new Error(PRICE_ADMIN_ONLY);
  const note = `Bulk price → ${input.price === null ? "cleared" : `₹${input.price}`}${input.approve ? " (approved)" : ""}${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, ids, actor, note, async (tx, r) => {
    if (!r.listingProduct) return { skip: NO_LISTING };
    const n = await writeListingPrice(tx, r, nextPrice(r.listingProduct, input.price, input.approve), actor, note);
    return { changed: n > 0 };
  });
}

/** ADMIN only. Listings without an Onespot price cannot be approved. */
export async function bulkApprovePrice(db: Db, ids: string[], input: BulkApproveInput, actor: Actor): Promise<BulkResult> {
  if (actor.role !== "ADMIN") throw new Error(PRICE_ADMIN_ONLY);
  const note = `Bulk ${input.approved ? "approve" : "unapprove"} price${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, ids, actor, note, async (tx, r) => {
    const l = r.listingProduct;
    if (!l) return { skip: NO_LISTING };
    if (input.approved && !(l.price > 0)) return { skip: "No Onespot price set" };
    const n = await writeListingPrice(tx, r, { price: l.price, priceApproved: input.approved }, actor, note);
    return { changed: n > 0 };
  });
}

export async function bulkSetActive(db: Db, ids: string[], input: BulkActiveInput, actor: Actor): Promise<BulkResult> {
  const note = `Bulk ${input.isActive ? "activate" : "deactivate"}${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, ids, actor, note, (tx, r) => {
    const changes: ChangeRow[] = [];
    diff("isActive", r.isActive, input.isActive, changes);
    return updateFitment(tx, r, { isActive: input.isActive }, changes, actor, note);
  });
}

/** ADMIN + STAFF. Publishing re-checks checkListingPublishable per row; failing rows are skipped with the reasons. */
export async function bulkSetPublished(db: Db, ids: string[], input: BulkPublishInput, actor: Actor): Promise<BulkResult> {
  const note = `Bulk ${input.publish ? "publish" : "unpublish"}${input.note ? `: ${input.note}` : ""}`;
  const dupCache: { set?: Set<string> } = {}; // duplicate pairs computed once per bulk run
  return runBulk(db, ids, actor, note, (tx, r) => publishInTx(tx, r.id, input.publish, actor, note, dupCache), false);
}

// ─────────────────────────────── Manufacturers (MotorcycleBrand)

export async function listPowertronicManufacturers(db: Db, includeAll: boolean) {
  const productId = await findPowertronicProductId(db);
  const brands = await db.motorcycleBrand.findMany({
    where: includeAll || !productId ? {} : { performanceFitments: { some: { productId } } },
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      _count: { select: { motorcycles: true, performanceFitments: true } },
    },
    orderBy: { name: "asc" },
  });
  const byStatus = productId
    ? await db.performanceFitment.groupBy({ by: ["manufacturerId", "status"], where: { productId }, _count: { _all: true } })
    : [];
  return brands.map((b) => {
    const mine = byStatus.filter((s) => s.manufacturerId === b.id);
    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      isActive: b.isActive,
      motorcycles: b._count.motorcycles,
      fitmentsAll: b._count.performanceFitments,
      records: mine.reduce((n, s) => n + s._count._all, 0),
      verified: mine.find((s) => s.status === "OFFICIALLY_VERIFIED")?._count._all ?? 0,
    };
  });
}

async function uniqueBrandSlug(db: Db, name: string): Promise<string> {
  const base = slugify(name) || "manufacturer";
  for (let i = 1; i < 100; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await db.motorcycleBrand.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  throw new Error("Could not generate a unique slug");
}

export type ManufacturerResult = { ok: true; id: string; name: string } | { ok: false; error: string };

export async function createManufacturer(db: Db, name: string): Promise<ManufacturerResult> {
  const existing = await db.motorcycleBrand.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { id: true, name: true } });
  if (existing) return { ok: false, error: `“${existing.name}” already exists — choose it from the list.` };
  const slug = await uniqueBrandSlug(db, name);
  const b = await db.motorcycleBrand.create({ data: { name, slug }, select: { id: true, name: true } });
  return { ok: true, id: b.id, name: b.name };
}

/** Renames only — the slug is generated once and never changes (it is part of URLs and fitment keys). */
export async function renameManufacturer(db: Db, id: string, name: string): Promise<ManufacturerResult> {
  const b = await db.motorcycleBrand.findUnique({ where: { id }, select: { id: true } });
  if (!b) return { ok: false, error: "Manufacturer not found." };
  const clash = await db.motorcycleBrand.findFirst({ where: { name: { equals: name, mode: "insensitive" }, NOT: { id } }, select: { name: true } });
  if (clash) return { ok: false, error: `Another manufacturer is already called “${clash.name}”.` };
  const u = await db.motorcycleBrand.update({ where: { id }, data: { name }, select: { id: true, name: true } });
  return { ok: true, id: u.id, name: u.name };
}

/** Deletes only a manufacturer with no motorcycles and no fitment records of any product. */
export async function deleteManufacturer(db: Db, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const b = await db.motorcycleBrand.findUnique({ where: { id }, select: { name: true, _count: { select: { motorcycles: true, performanceFitments: true } } } });
  if (!b) return { ok: false, error: "Manufacturer not found." };
  if (b._count.motorcycles || b._count.performanceFitments) {
    return { ok: false, error: `“${b.name}” has ${b._count.motorcycles} motorcycle model(s) and ${b._count.performanceFitments} fitment record(s) and cannot be deleted.` };
  }
  await db.motorcycleBrand.delete({ where: { id } });
  return { ok: true };
}

// ─────────────────────────────── Import history & change feed

/** Every PowerTRONIC batch kind (dataset/CSV import, listing sync, PDF provenance, official matching, images …). */
export async function listPowertronicBatches(db: Db, take = 50, kind?: string) {
  return db.importBatch.findMany({
    where: kind ? { kind } : { kind: { startsWith: POWERTRONIC_BATCH_PREFIX } },
    include: { user: { select: { name: true } }, _count: { select: { logs: true } } },
    orderBy: { startedAt: "desc" },
    take,
  });
}

export async function listPowertronicBatchKinds(db: Db): Promise<string[]> {
  const rows = await db.importBatch.groupBy({ by: ["kind"], where: { kind: { startsWith: POWERTRONIC_BATCH_PREFIX } } });
  return rows.map((r) => r.kind).sort();
}

export async function listBatchLogs(db: Db, batchId: string) {
  const batch = await db.importBatch.findFirst({ where: { id: batchId, kind: { startsWith: POWERTRONIC_BATCH_PREFIX } }, include: { user: { select: { name: true } } } });
  if (!batch) return null;
  const logs = await db.importLog.findMany({ where: { batchId }, orderBy: { createdAt: "asc" }, take: 1000 });
  return { batch, logs };
}

export const VERIFICATION_FIELDS = ["status", "sourceType", "sourceUrl", "lastVerifiedAt", "created", "generationStatus", "generationSourceUrls"];
export const PRICE_FIELDS = ["onespotPrice", "priceApproved", "referenceMrp", "mrpConfirmedAt", "mrpVerification", "officialMrp", "listingStatus"];

export async function listRecentChanges(db: Db, kind: "all" | "verification" | "price", take = 80) {
  const productId = await findPowertronicProductId(db);
  if (!productId) return [];
  const fields = kind === "verification" ? VERIFICATION_FIELDS : kind === "price" ? PRICE_FIELDS : [...VERIFICATION_FIELDS, ...PRICE_FIELDS];
  return db.performanceFitmentChange.findMany({
    where: { fitment: { productId }, field: { in: fields } },
    include: {
      user: { select: { name: true } },
      fitment: { select: { id: true, modelName: true, variant: true, yearLabel: true, manufacturer: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}
