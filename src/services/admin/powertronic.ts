import "server-only";
// Admin data layer for Race Dynamics PowerTRONIC compatibility records (PerformanceFitment).
// Every mutation writes a PerformanceFitmentChange row per changed field; rows are never merged.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { slugify } from "@/lib/format";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { findDuplicateCandidates, fitmentKey, parseYearLabel } from "@/lib/powertronic/years";
import type { BulkActiveInput, BulkApproveInput, BulkPriceInput, BulkStatusInput, FitmentFilters, FitmentInput } from "@/validations/powertronic";
import { ensurePowertronicCatalog } from "./powertronic-import";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;
export type Actor = { id: string; role: Role };

export const FITMENT_PAGE_SIZE = 50;
export const POWERTRONIC_BATCH_KIND = "POWERTRONIC_IMPORT";
const TX_OPTS = { timeout: 60_000, maxWait: 10_000 } as const;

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

/** Id of the PowerTRONIC ECU product the fitments belong to (created on demand by the import service). */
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
        { ecuVersion: contains },
        { yearLabel: contains },
        { manufacturer: { name: contains } },
      ],
    });
  }
  if (f.mfr) and.push({ manufacturerId: f.mfr });
  if (f.status) and.push({ status: f.status });
  if (f.source) and.push({ sourceType: f.source });
  if (f.price === "none") and.push({ onespotPrice: null });
  if (f.price === "unapproved") and.push({ onespotPrice: { not: null }, priceApproved: false });
  if (f.price === "approved") and.push({ priceApproved: true });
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

const listInclude = {
  manufacturer: { select: { id: true, name: true, slug: true } },
  motorcycle: { select: { id: true, model: true } },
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

/** All records matching the filters (export). Includes manufacturer and linked motorcycle. */
export async function listFitmentsForExport(db: Db, f: FitmentFilters) {
  const productId = await findPowertronicProductId(db);
  if (!productId) return [];
  const dup = f.dup === "only" ? await getDuplicateMap(db, productId) : undefined;
  return db.performanceFitment.findMany({
    where: buildFitmentWhere(productId, f, dup ? [...dup.keys()] : undefined),
    include: { manufacturer: true, motorcycle: true },
    orderBy: buildOrderBy(f),
  });
}

export async function getFitmentKpis(db: Db, productId: string | null, dup: DuplicateMap) {
  if (!productId) return { total: 0, manufacturers: 0, verified: 0, pending: 0, unavailable: 0, duplicates: 0, duplicatePairs: 0, awaitingApproval: 0, inactive: 0 };
  const [byStatus, mfrs, awaitingApproval, inactive] = await Promise.all([
    db.performanceFitment.groupBy({ by: ["status"], where: { productId }, _count: { _all: true } }),
    db.performanceFitment.groupBy({ by: ["manufacturerId"], where: { productId } }),
    db.performanceFitment.count({ where: { productId, onespotPrice: { not: null }, priceApproved: false } }),
    db.performanceFitment.count({ where: { productId, isActive: false } }),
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

// ─────────────────────────────── Detail / form

export async function getFitmentDetail(db: Db, id: string) {
  const f = await db.performanceFitment.findUnique({
    where: { id },
    include: {
      manufacturer: { select: { id: true, name: true, slug: true } },
      motorcycle: { select: { id: true, model: true, slug: true } },
      verifiedBy: { select: { name: true } },
      product: { select: { id: true, name: true, sku: true } },
      history: { orderBy: { createdAt: "desc" }, take: 300, include: { user: { select: { name: true } } } },
    },
  });
  if (!f) return null;
  const dup = await getDuplicateMap(db, f.productId, f.manufacturerId);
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
  return { fitment: f, duplicates };
}

export function toFitmentFormInput(f: {
  manufacturerId: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  ecuVersion: string | null;
  referenceMrp: number | null;
  mrpConfirmedAt: Date | null;
  onespotPrice: number | null;
  priceApproved: boolean;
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
    ecuVersion: f.ecuVersion ?? "",
    referenceMrp: f.referenceMrp,
    mrpConfirmed: !!f.mrpConfirmedAt,
    onespotPrice: f.onespotPrice,
    priceApproved: f.priceApproved,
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
  | { ok: true; id: string; changes: number }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]>; duplicateId?: string };

const DEDUPE_MSG = "A record for this model and year label already exists";
const PRICE_ADMIN_ONLY = "Only an admin can change the Onespot price, price approval or MRP confirmation.";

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

  // ── pricing (ADMIN only)
  const curPrice = cur?.onespotPrice ?? null;
  const curApproved = cur?.priceApproved ?? false;
  const curMrpConfirmed = !!cur?.mrpConfirmedAt;
  if (!isAdmin && (input.onespotPrice !== curPrice || input.priceApproved !== curApproved || input.mrpConfirmed !== curMrpConfirmed)) {
    return { ok: false, error: PRICE_ADMIN_ONLY };
  }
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
    ecuVersion: input.ecuVersion || null,
    referenceMrp: input.referenceMrp,
    mrpConfirmedAt,
    onespotPrice: isAdmin ? input.onespotPrice : curPrice,
    priceApproved: isAdmin ? input.priceApproved : curApproved,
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
    diff("ecuVersion", cur.ecuVersion, data.ecuVersion, changes);
    diff("referenceMrp", cur.referenceMrp, data.referenceMrp, changes);
    diff("mrpConfirmedAt", cur.mrpConfirmedAt, data.mrpConfirmedAt, changes);
    diff("onespotPrice", cur.onespotPrice, data.onespotPrice, changes);
    diff("priceApproved", cur.priceApproved, data.priceApproved, changes);
    diff("status", cur.status, data.status, changes);
    diff("sourceType", cur.sourceType, data.sourceType, changes);
    diff("sourceRef", cur.sourceRef, data.sourceRef, changes);
    diff("sourceUrl", cur.sourceUrl, data.sourceUrl, changes);
    diff("lastVerifiedAt", cur.lastVerifiedAt, data.lastVerifiedAt, changes);
    diff("adminNotes", cur.adminNotes, data.adminNotes, changes);
    diff("isActive", cur.isActive, data.isActive, changes);
    diff("motorcycle", cur.motorcycle?.model, motorcycle?.model, changes);
    if (!changes.length) return { ok: true, id: cur.id, changes: 0 };
  }

  const note = input.changeNote || null;
  try {
    const savedId = await db.$transaction(async (tx) => {
      if (cur) {
        await tx.performanceFitment.update({ where: { id: cur.id }, data });
        await writeChanges(tx, cur.id, changes, actor.id, note);
        return cur.id;
      }
      const created = await tx.performanceFitment.create({ data: { ...data, productId } });
      await writeChanges(
        tx,
        created.id,
        [{ field: "created", oldValue: null, newValue: `${manufacturer.name} ${data.modelName}${variant ? ` (${variant})` : ""} · ${data.yearLabel} · ${data.status}` }],
        actor.id,
        note ?? "Created in admin",
      );
      return created.id;
    }, TX_OPTS);
    return { ok: true, id: savedId, changes: cur ? changes.length : 1 };
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") {
      const other = await db.performanceFitment.findFirst({ where: { productId, dedupeKey }, select: { id: true } });
      return { ok: false, error: DEDUPE_MSG, duplicateId: other?.id, fieldErrors: { yearLabel: [DEDUPE_MSG] } };
    }
    throw e;
  }
}

// ─────────────────────────────── Bulk operations

export type BulkResult = { updated: number; unchanged: number; skipped: { id: string; label: string; reason: string }[] };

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
  onespotPrice: true,
  priceApproved: true,
  isActive: true,
  manufacturer: { select: { name: true } },
} satisfies Prisma.PerformanceFitmentSelect;
type BulkRow = Prisma.PerformanceFitmentGetPayload<{ select: typeof bulkSelect }>;

const label = (r: BulkRow) => `${r.manufacturer.name} ${r.modelName} (${r.yearLabel})`;

async function runBulk(
  db: Db,
  ids: string[],
  actor: Actor,
  note: string,
  plan: (r: BulkRow) => { skip: string } | { data: Prisma.PerformanceFitmentUpdateInput; changes: ChangeRow[] },
): Promise<BulkResult> {
  const productId = await findPowertronicProductId(db);
  const result: BulkResult = { updated: 0, unchanged: 0, skipped: [] };
  if (!productId) return result;
  const rows = await db.performanceFitment.findMany({ where: { id: { in: ids }, productId }, select: bulkSelect });
  const now = new Date();
  await db.$transaction(async (tx) => {
    for (const r of rows) {
      const p = plan(r);
      if ("skip" in p) {
        result.skipped.push({ id: r.id, label: label(r), reason: p.skip });
        continue;
      }
      if (!p.changes.length) {
        result.unchanged++;
        continue;
      }
      await tx.performanceFitment.update({ where: { id: r.id }, data: { ...p.data, onespotEditedAt: now } });
      await writeChanges(tx, r.id, p.changes, actor.id, note);
      result.updated++;
    }
  }, TX_OPTS);
  for (const missing of ids.filter((i) => !rows.some((r) => r.id === i))) result.skipped.push({ id: missing, label: missing, reason: "Record not found" });
  return result;
}

export async function bulkSetStatus(db: Db, input: BulkStatusInput, actor: Actor): Promise<BulkResult> {
  const now = new Date();
  const verified = input.status === "OFFICIALLY_VERIFIED";
  const note = `Bulk status → ${input.status}${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, input.ids, actor, note, (r) => {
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
    return { data, changes };
  });
}

/** ADMIN only (checked by the action). A changed price loses its approval unless `approve` is set. */
export async function bulkSetPrice(db: Db, input: BulkPriceInput, actor: Actor): Promise<BulkResult> {
  const note = `Bulk price → ${input.price === null ? "cleared" : `₹${input.price}`}${input.approve ? " (approved)" : ""}${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, input.ids, actor, note, (r) => {
    const price = input.price;
    const priceApproved = price === null ? false : input.approve ? true : price === r.onespotPrice ? r.priceApproved : false;
    const changes: ChangeRow[] = [];
    diff("onespotPrice", r.onespotPrice, price, changes);
    diff("priceApproved", r.priceApproved, priceApproved, changes);
    return { data: { onespotPrice: price, priceApproved }, changes };
  });
}

/** ADMIN only (checked by the action). Records without an Onespot price cannot be approved. */
export async function bulkApprovePrice(db: Db, input: BulkApproveInput, actor: Actor): Promise<BulkResult> {
  const note = `Bulk ${input.approved ? "approve" : "unapprove"} price${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, input.ids, actor, note, (r) => {
    if (input.approved && !(r.onespotPrice && r.onespotPrice > 0)) return { skip: "No Onespot price set" };
    const changes: ChangeRow[] = [];
    diff("priceApproved", r.priceApproved, input.approved, changes);
    return { data: { priceApproved: input.approved }, changes };
  });
}

export async function bulkSetActive(db: Db, input: BulkActiveInput, actor: Actor): Promise<BulkResult> {
  const note = `Bulk ${input.isActive ? "activate" : "deactivate"}${input.note ? `: ${input.note}` : ""}`;
  return runBulk(db, input.ids, actor, note, (r) => {
    const changes: ChangeRow[] = [];
    diff("isActive", r.isActive, input.isActive, changes);
    return { data: { isActive: input.isActive }, changes };
  });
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

export async function listPowertronicBatches(db: Db, take = 50) {
  return db.importBatch.findMany({
    where: { kind: POWERTRONIC_BATCH_KIND },
    include: { user: { select: { name: true } }, _count: { select: { logs: true } } },
    orderBy: { startedAt: "desc" },
    take,
  });
}

export async function listBatchLogs(db: Db, batchId: string) {
  const batch = await db.importBatch.findFirst({ where: { id: batchId, kind: POWERTRONIC_BATCH_KIND }, include: { user: { select: { name: true } } } });
  if (!batch) return null;
  const logs = await db.importLog.findMany({ where: { batchId }, orderBy: { createdAt: "asc" }, take: 1000 });
  return { batch, logs };
}

export const VERIFICATION_FIELDS = ["status", "sourceType", "sourceUrl", "lastVerifiedAt", "created"];
export const PRICE_FIELDS = ["onespotPrice", "priceApproved", "referenceMrp", "mrpConfirmedAt"];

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
