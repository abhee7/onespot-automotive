import "server-only";
// Admin data layer for FuelX (Admin > ECU & Fuel Management), plus evidence and duplicate review for both families.
// Every function that takes a record id loads it together with its product line, so a FuelX action can never change a
// PowerTRONIC record and the other way round. Every change writes a PerformanceFitmentChange row. The Onespot price, its
// approval and the publish state live on the listing Product; publishing uses the shared gate (powertronic-gate.ts).
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { can } from "@/lib/auth/permissions";
import { EVIDENCE_LABEL, isOfficialPage, provesCompatibility, supportsLine } from "@/lib/ecu/evidence";
import { FUELX, isFuelxLine, LINES, RACE_DYNAMICS, type FuelxLine, type ProductLine } from "@/lib/ecu/families";
import { FITMENT_STATUS_LABEL } from "@/lib/powertronic/constants";
import { findDuplicateCandidates, fitmentKey, normalizeModel, parseYearLabel } from "@/lib/powertronic/years";
import {
  DUPLICATE_REVIEW_FIELD,
  duplicateReviewValue,
  evidenceIssues,
  FUELX_BULK_MAX,
  fuelxLineFromKey,
  pairKey,
  reviewedPairs,
  type DuplicateReviewInput,
  type EcuGroup,
  type EvidenceData,
  type FuelxArchiveInput,
  type FuelxBulkInput,
  type FuelxFilters,
  type FuelxRecordData,
  type FuelxStatusInput,
} from "@/validations/fuelx";
import type { ListingApprovalInput, ListingPriceInput, ListingPublishInput } from "@/validations/powertronic";
import { ensureFuelxFamilies, makerResolver } from "./catalogue/ecu-import";
import { bikeName, fuelxCopy, fuelxListingName, fuelxListingSlug } from "./catalogue/ecu-map";
import { uniqueSlug } from "./catalogue/normalise";
import { RACE_DYNAMICS_SOURCE_KEY } from "./catalogue/sources";
import { ensureEcuCategory } from "./ecu-category";
import { enforcePublishRules, getPublishCheck, setProductStatus, type AutoUnpublished } from "./powertronic-gate";
import { logPriceChanges } from "./pricing";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;
export type Actor = { id: string; role: Role };
export type Fail = { ok: false; error: string; fieldErrors?: Record<string, string[]>; reasons?: string[] };
export type Changed = { ok: true; changes: number; autoUnpublished: AutoUnpublished[] };

export const FUELX_PAGE_SIZE = 50;
const TX_OPTS = { timeout: 120_000, maxWait: 10_000 } as const;
const FX = { productLine: { in: [...FUELX.lines] } } satisfies Prisma.PerformanceFitmentWhereInput;
const groupWhere = (g: EcuGroup): Prisma.PerformanceFitmentWhereInput => (g === "fuelx" ? FX : { productLine: "POWERTRONIC" });

const NOT_FOUND = "Record not found.";
const NO_LISTING = "This record has no listing yet. Create the draft listing first.";
export const FUELX_ADMIN_ONLY = "Only an admin can change prices, approval, verification, publishing or archiving.";
const fail = (error: string, fieldErrors?: Record<string, string[]>): Fail => ({ ok: false, error, fieldErrors });
const isApprover = (actor: Actor) => can(actor.role, "catalogue.approve");
const denied = (actor: Actor): Fail | null => (isApprover(actor) ? null : fail(FUELX_ADMIN_ONLY));

// ─────────────────────────────── Change log

type ChangeRow = { field: string; oldValue: string | null; newValue: string | null };
const str = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : v instanceof Date ? v.toISOString() : String(v));
function diff(field: string, before: unknown, after: unknown, out: ChangeRow[]) {
  const [oldValue, newValue] = [str(before), str(after)];
  if (oldValue !== newValue) out.push({ field, oldValue, newValue });
}
async function writeChanges(tx: Tx, fitmentId: string, rows: ChangeRow[], userId: string, note: string | null) {
  if (rows.length) await tx.performanceFitmentChange.createMany({ data: rows.map((r) => ({ ...r, note, fitmentId, userId })) });
}

// ─────────────────────────────── Duplicates (never merged, never deleted)

export type DuplicatePair = { a: string; b: string; reason: string; reviewed: boolean };

/** Possible duplicates of one group. Records of different product lines are never compared with each other. */
export async function findPairs(db: Db, group: EcuGroup): Promise<DuplicatePair[]> {
  const [rows, reviews] = await Promise.all([
    db.performanceFitment.findMany({ where: groupWhere(group), select: { id: true, productId: true, manufacturerId: true, modelName: true, variant: true, years: true, yearLabel: true } }),
    db.performanceFitmentChange.findMany({ where: { field: DUPLICATE_REVIEW_FIELD, fitment: groupWhere(group) }, select: { fitmentId: true, newValue: true, createdAt: true } }),
  ]);
  const kept = reviewedPairs(reviews);
  return findDuplicateCandidates(rows.map((r) => ({ id: r.id, manufacturer: `${r.productId}|${r.manufacturerId}`, model: r.modelName, variant: r.variant, years: r.years, yearLabel: r.yearLabel }))).map((p) => ({
    a: p.ids[0],
    b: p.ids[1],
    reason: p.reason,
    reviewed: kept.has(pairKey(p.ids[0], p.ids[1])),
  }));
}

const pairRecordSelect = {
  id: true,
  ref: true,
  productLine: true,
  modelName: true,
  variant: true,
  yearLabel: true,
  status: true,
  isActive: true,
  manufacturer: { select: { name: true } },
  listingProduct: { select: { sku: true, status: true } },
} satisfies Prisma.PerformanceFitmentSelect;

export async function listDuplicatePairs(db: Db, group: EcuGroup) {
  const pairs = await findPairs(db, group);
  const ids = [...new Set(pairs.flatMap((p) => [p.a, p.b]))];
  const [records, notes] = await Promise.all([
    db.performanceFitment.findMany({ where: { id: { in: ids } }, select: pairRecordSelect }),
    db.performanceFitmentChange.findMany({
      where: { field: DUPLICATE_REVIEW_FIELD, fitmentId: { in: ids } },
      orderBy: { createdAt: "desc" },
      select: { fitmentId: true, newValue: true, note: true, createdAt: true, user: { select: { name: true } } },
    }),
  ]);
  const byId = new Map(records.map((r) => [r.id, r]));
  return pairs.flatMap((p) => {
    const a = byId.get(p.a);
    const b = byId.get(p.b);
    if (!a || !b) return [];
    const last = notes.find((n) => n.fitmentId === p.a && n.newValue?.endsWith(` ${p.b}`));
    return [{ a, b, reason: p.reason, reviewed: p.reviewed, review: last ? { note: last.note, at: last.createdAt, by: last.user?.name ?? null } : null }];
  });
}

/** ADMIN only. Records the decision on both records; `kept: false` opens the pair again. */
export async function reviewDuplicate(db: Db, input: DuplicateReviewInput, actor: Actor): Promise<Changed | Fail> {
  const no = denied(actor);
  if (no) return no;
  const two = await db.performanceFitment.findMany({ where: { id: { in: [input.a, input.b] } }, select: { id: true, productId: true, productLine: true } });
  if (two.length !== 2) return fail(NOT_FOUND);
  if (two[0].productId !== two[1].productId) return fail("These records belong to different products, so they are not duplicates of each other.");
  const pair = (await findPairs(db, two[0].productLine === "POWERTRONIC" ? "powertronic" : "fuelx")).find((p) => pairKey(p.a, p.b) === pairKey(input.a, input.b));
  if (!pair) return fail("These two records are no longer flagged as possible duplicates.");
  if (pair.reviewed === input.kept) return { ok: true, changes: 0, autoUnpublished: [] };
  const autoUnpublished = await db.$transaction(async (tx) => {
    const row = (fitmentId: string, other: string) => ({ fitmentId, field: DUPLICATE_REVIEW_FIELD, newValue: duplicateReviewValue(other, input.kept), note: input.note || null, userId: actor.id });
    await tx.performanceFitmentChange.createMany({ data: [row(input.a, input.b), row(input.b, input.a)] });
    return enforcePublishRules(tx, [input.a, input.b], { userId: actor.id, note: "duplicate review changed" });
  }, TX_OPTS);
  return { ok: true, changes: 1, autoUnpublished };
}

/** Pairs of one record, for its detail page (either family). */
export async function duplicatesOf(db: Db, id: string, group: EcuGroup) {
  return (await listDuplicatePairs(db, group)).flatMap((p) => (p.a.id === id ? [{ other: p.b, ...p }] : p.b.id === id ? [{ other: p.a, ...p }] : []));
}

// ─────────────────────────────── List

const listingSelect = { id: true, sku: true, name: true, slug: true, status: true, price: true, priceApproved: true, isActive: true, publishedAt: true, images: { select: { permission: true } } } satisfies Prisma.ProductSelect;
type Permissions = { permission: string }[];

export type ImageState = "uploaded" | "authorized" | "pending" | "none";
export function imageState(images: Permissions | undefined): ImageState {
  const has = (p: string) => !!images?.some((i) => i.permission === p);
  return has("UPLOADED") ? "uploaded" : has("AUTHORIZED") ? "authorized" : images?.length ? "pending" : "none";
}

export function fuelxWhere(f: FuelxFilters, openDuplicates: readonly string[]): Prisma.PerformanceFitmentWhereInput {
  const and: Prisma.PerformanceFitmentWhereInput[] = [FX];
  const listing = (is: Prisma.ProductWhereInput) => and.push({ listingProduct: { is } });
  const noImage = (permission: "UPLOADED" | "AUTHORIZED"): Prisma.ProductWhereInput => ({ images: { none: { permission } } });
  const line = fuelxLineFromKey(f.line);
  if (line) and.push({ productLine: line });
  if (f.q) {
    const c = { contains: f.q, mode: "insensitive" as const };
    and.push({ OR: [{ modelName: c }, { variant: c }, { ref: c }, { yearLabel: c }, { adminNotes: c }, { manufacturer: { name: c } }, { listingProduct: { is: { sku: c } } }] });
  }
  if (f.mfr) and.push({ manufacturerId: f.mfr });
  if (f.status) and.push({ status: f.status });
  if (f.ev) and.push({ evidence: f.ev === "none" ? { none: {} } : { some: { kind: f.ev } } });
  if (f.img === "uploaded") listing({ images: { some: { permission: "UPLOADED" } } });
  if (f.img === "authorized") listing({ ...noImage("UPLOADED"), AND: [{ images: { some: { permission: "AUTHORIZED" } } }] });
  if (f.img === "pending") listing({ ...noImage("UPLOADED"), AND: [noImage("AUTHORIZED"), { images: { some: {} } }] });
  if (f.img === "none") and.push({ OR: [{ listingProductId: null }, { listingProduct: { is: { images: { none: {} } } } }] });
  if (f.price === "none") and.push({ OR: [{ listingProductId: null }, { listingProduct: { is: { price: { lte: 0 } } } }] });
  if (f.price === "unapproved") listing({ price: { gt: 0 }, priceApproved: false });
  if (f.price === "approved") listing({ priceApproved: true });
  if (f.listing === "published") listing({ status: "PUBLISHED" });
  if (f.listing === "draft") listing({ status: { in: ["DRAFT", "NEEDS_REVIEW"] } });
  if (f.listing === "archived") listing({ status: "ARCHIVED" });
  if (f.listing === "none") and.push({ listingProductId: null });
  if (f.active) and.push({ isActive: f.active === "yes" });
  if (f.dup) and.push({ id: { in: [...openDuplicates] } });
  return { AND: and };
}

const ORDER = [{ manufacturer: { name: "asc" } }, { modelName: "asc" }, { yearFrom: { sort: "asc", nulls: "last" } }, { productLine: "asc" }, { id: "asc" }] satisfies Prisma.PerformanceFitmentOrderByWithRelationInput[];
const openIds = (pairs: DuplicatePair[]) => [...new Set(pairs.filter((p) => !p.reviewed).flatMap((p) => [p.a, p.b]))];

export async function listFuelx(db: Db, f: FuelxFilters, page: number) {
  const pairs = await findPairs(db, "fuelx");
  const open = openIds(pairs);
  const where = fuelxWhere(f, open);
  const total = await db.performanceFitment.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / FUELX_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const items = await db.performanceFitment.findMany({
    where,
    orderBy: ORDER,
    skip: (current - 1) * FUELX_PAGE_SIZE,
    take: FUELX_PAGE_SIZE,
    include: { manufacturer: { select: { name: true, isActive: true } }, listingProduct: { select: listingSelect }, evidence: { select: { kind: true } } },
  });
  return { items, duplicateIds: new Set(open), openPairs: pairs.filter((p) => !p.reviewed).length, total, page: current, pageCount };
}

export async function getFuelxCounts(db: Db) {
  const n = (w: Prisma.PerformanceFitmentWhereInput) => db.performanceFitment.count({ where: { AND: [FX, w] } });
  const [byLine, verified, toVerify, hidden, noPrice, toApprove, published, photosWaiting] = await Promise.all([
    db.performanceFitment.groupBy({ by: ["productLine"], where: FX, _count: { _all: true } }),
    n({ status: "OFFICIALLY_VERIFIED" }),
    n({ status: { in: ["NEEDS_VERIFICATION", "SOURCE_DOCUMENT"] } }),
    n({ isActive: false }),
    n({ OR: [{ listingProductId: null }, { listingProduct: { is: { price: { lte: 0 } } } }] }),
    n({ listingProduct: { is: { price: { gt: 0 }, priceApproved: false } } }),
    n({ listingProduct: { is: { status: "PUBLISHED" } } }),
    n(fuelxWhere({ img: "pending" }, [])),
  ]);
  const lines = Object.fromEntries(FUELX.lines.map((l) => [l, byLine.find((b) => b.productLine === l)?._count._all ?? 0])) as Record<FuelxLine, number>;
  return { lines, total: Object.values(lines).reduce((a, b) => a + b, 0), verified, toVerify, hidden, noPrice, toApprove, published, photosWaiting };
}

export const listFuelxManufacturers = (db: Db) => db.motorcycleBrand.findMany({ where: { performanceFitments: { some: FX } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
export const listAllManufacturers = (db: Db) => db.motorcycleBrand.findMany({ select: { id: true, name: true, isActive: true }, orderBy: { name: "asc" } });

// ─────────────────────────────── Detail

export const listEvidence = (db: Db, fitmentId: string) =>
  db.fitmentEvidence.findMany({ where: { fitmentId }, orderBy: [{ kind: "asc" }, { createdAt: "asc" }], include: { checkedBy: { select: { name: true } } } });

export async function getFuelxDetail(db: Db, id: string) {
  const f = await db.performanceFitment.findFirst({
    where: { id, ...FX },
    include: {
      manufacturer: { select: { id: true, name: true, slug: true, isActive: true } },
      motorcycle: { select: { id: true, model: true } },
      verifiedBy: { select: { name: true } },
      listingProduct: { select: listingSelect },
      history: { orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { name: true } } } },
    },
  });
  if (!f || !isFuelxLine(f.productLine)) return null;
  const [evidence, publish, duplicates, priceLog] = await Promise.all([
    listEvidence(db, f.id),
    getPublishCheck(db, f.id),
    duplicatesOf(db, f.id, "fuelx"),
    f.listingProductId
      ? db.priceChangeLog.findMany({ where: { productId: f.listingProductId }, orderBy: { createdAt: "desc" }, take: 20, include: { user: { select: { name: true } } } })
      : Promise.resolve([]),
  ]);
  return { fitment: { ...f, productLine: f.productLine as FuelxLine }, evidence, proven: provesCompatibility(evidence, f.productLine), publish, duplicates, priceLog };
}

// ─────────────────────────────── Evidence (both families)

/**
 * ADMIN + STAFF. `group` is the family of the screen that calls this; a record of the other family is "not found".
 * Evidence alone changes no status: an admin verifies the record afterwards.
 */
export async function addEvidence(db: Db, fitmentId: string, group: EcuGroup, input: EvidenceData, actor: Actor): Promise<{ ok: true } | Fail> {
  const f = await db.performanceFitment.findFirst({ where: { id: fitmentId, ...groupWhere(group) }, select: { id: true, productLine: true, officialProductUrl: true, evidence: { select: { kind: true, url: true, quote: true } } } });
  if (!f) return fail(NOT_FOUND);
  const issues = evidenceIssues(input, f.productLine);
  if (issues.length) return fail(issues[0].message, Object.fromEntries(issues.map((i) => [i.path, [i.message]])));
  if (f.evidence.some((e) => e.kind === input.kind && (input.url ? e.url === input.url : e.quote === input.quote))) return fail("This evidence is already recorded.", { url: ["Already recorded for this motorcycle"] });
  await db.$transaction(async (tx) => {
    await tx.fitmentEvidence.create({ data: evidenceRow(input, f.productLine, f.id, actor) });
    await writeChanges(tx, f.id, [{ field: "evidence", oldValue: null, newValue: [EVIDENCE_LABEL[input.kind], input.url].filter(Boolean).join(": ") }], actor.id, input.quote.slice(0, 300) || null);
    if (input.kind === "PRODUCT_PAGE" && !f.officialProductUrl) {
      await tx.performanceFitment.update({ where: { id: f.id }, data: { officialProductUrl: input.url } });
      await writeChanges(tx, f.id, [{ field: "officialProductUrl", oldValue: null, newValue: input.url }], actor.id, "From the added evidence");
    }
  });
  return { ok: true };
}

const evidenceRow = (e: EvidenceData, line: ProductLine, fitmentId: string, actor: Actor) => ({
  fitmentId,
  kind: e.kind,
  url: e.url || null,
  title: e.title || null,
  quote: e.quote || null,
  yearsText: e.yearsText || null,
  generation: LINES[line].hasGeneration ? e.generation : null, // FuelX has no V3 / V4
  checkedAt: new Date(),
  checkedById: actor.id,
});

// ─────────────────────────────── Create / edit

type BikeFields = { modelName: string; variant: string | null; yearLabel: string };
const bikeOf = (maker: { name: string; slug: string }, f: BikeFields) => ({ manufacturer: maker.name, manufacturerSlug: maker.slug, model: f.modelName, configuration: f.variant, yearLabel: f.yearLabel });

/** Text of a FuelX listing. Only a record with an official product page may say that the official store lists it. */
function listingText(line: FuelxLine, bike: ReturnType<typeof bikeOf>, onStore: boolean) {
  const copy = fuelxCopy(line, bike);
  const plain = `This listing is for the ${bikeName(bike)} (${bike.yearLabel}).${bike.configuration ? " Check that your motorcycle matches this exact configuration." : ""} Our team confirms the right unit for your motorcycle before we supply it.`;
  const facts = copy.description.split("\n\n").slice(0, -1);
  return { name: fuelxListingName(line, bike), shortDescription: copy.shortDescription, description: onStore ? copy.description : [...facts, plain].join("\n\n"), specs: copy.specs };
}

async function nextFuelxRef(tx: Tx, line: FuelxLine): Promise<string> {
  const prefix = `${LINES[line].refPrefix}A`; // "A" = added by an admin; imported refs use the official store number
  const rows = await tx.performanceFitment.findMany({ where: { productLine: line, ref: { startsWith: prefix } }, select: { ref: true } });
  return `${prefix}${Math.max(0, ...rows.map((r) => Number(r.ref?.slice(prefix.length)) || 0)) + 1}`;
}

export type SaveFuelxResult = { ok: true; id: string; changes: number; listingTextKept: boolean; autoUnpublished: AutoUnpublished[] } | (Fail & { duplicateId?: string });

/**
 * ADMIN + STAFF. A new record always starts as "Needs verification" and hidden, with no price and no listing. The motorcycle
 * of an officially verified record can be changed by an admin only. The product line never changes after creation.
 */
export async function saveFuelxRecord(db: Db, id: string | null, input: FuelxRecordData, actor: Actor): Promise<SaveFuelxResult> {
  const cur = id
    ? await db.performanceFitment.findFirst({
        where: { id, ...FX },
        include: { manufacturer: { select: { id: true, name: true, slug: true } }, evidence: { select: { kind: true, url: true } }, listingProduct: { select: { id: true, name: true, shortDescription: true, description: true, specs: true } } },
      })
    : null;
  if (id && !cur) return fail(NOT_FOUND);
  const line = (cur?.productLine ?? input.line) as FuelxLine;
  if (cur && input.line !== cur.productLine) return fail(`This is a ${LINES[line].name} record. Add a separate record for another FuelX product.`, { line: ["The product cannot be changed"] });

  let years: { label: string; yearFrom: number | null; yearTo: number | null; years: number[] };
  if (cur && input.yearLabel === cur.yearLabel) years = { label: cur.yearLabel, yearFrom: cur.yearFrom, yearTo: cur.yearTo, years: cur.years };
  else {
    try {
      years = parseYearLabel(input.yearLabel);
    } catch {
      return fail("The years could not be read.", { yearLabel: ["Use e.g. 2017, 2017–2019, 2016–2021 & 2023 or Not specified"] });
    }
  }

  let maker: { id: string; name: string; slug: string } | null;
  if (input.manufacturerId) maker = await db.motorcycleBrand.findUnique({ where: { id: input.manufacturerId }, select: { id: true, name: true, slug: true } });
  else maker = await (await makerResolver(db)).resolve(input.newManufacturer); // an existing name is reused; a new one starts inactive
  if (!maker) return fail("Choose a valid manufacturer.", { manufacturerId: ["Manufacturer not found"] });

  const bike: BikeFields = { modelName: input.modelName, variant: input.variant || null, yearLabel: years.label };
  const bikeChanged = !!cur && (cur.manufacturerId !== maker.id || cur.modelName !== bike.modelName || cur.variant !== bike.variant || cur.yearLabel !== bike.yearLabel);
  if (cur && bikeChanged && cur.status === "OFFICIALLY_VERIFIED" && !isApprover(actor)) {
    return fail("This record is officially verified, so only an admin can change its motorcycle, configuration or years.");
  }

  const productId = cur?.productId ?? (await familyId(db, line));
  // compared by manufacturer id: a stored key keeps the old slug when a manufacturer's address is edited
  const keyOf = (f: BikeFields) => fitmentKey(maker.id, f.modelName, f.variant, f.yearLabel);
  const siblings = await db.performanceFitment.findMany({ where: { productId, manufacturerId: maker.id }, select: { id: true, ref: true, modelName: true, variant: true, yearLabel: true } });
  const clash = siblings.find((s) => s.id !== id && keyOf(s) === keyOf(bike));
  if (clash) return { ...fail(`${clash.ref ?? "Another record"} already covers this motorcycle, configuration and years.`, { yearLabel: ["A record for these years exists"] }), duplicateId: clash.id };

  // Shop by Bike link only for the exact same model name, as in the import
  const motos = await db.motorcycle.findMany({ where: { brandId: maker.id }, select: { id: true, model: true } });
  const moto = motos.find((m) => normalizeModel(m.model) === normalizeModel(bike.modelName)) ?? null;
  const motorcycleId = cur && !bikeChanged ? cur.motorcycleId : (moto?.id ?? null);
  const data = {
    modelName: bike.modelName,
    variant: bike.variant,
    yearLabel: years.label,
    yearFrom: years.yearFrom,
    yearTo: years.yearTo,
    years: years.years,
    adminNotes: input.adminNotes || null,
    manufacturerId: maker.id,
    motorcycleId,
    dedupeKey: fitmentKey(maker.slug, bike.modelName, bike.variant, years.label),
    onespotEditedAt: new Date(),
  };
  const note = input.changeNote || null;

  if (!cur) {
    const ev = input.evidence;
    const url = ev && isOfficialPage(ev.url) ? ev.url : null;
    const created = await db.$transaction(async (tx) => {
      const ref = await nextFuelxRef(tx, line);
      const row = await tx.performanceFitment.create({
        data: {
          ...data,
          ref,
          productLine: line,
          productId,
          status: "NEEDS_VERIFICATION",
          isActive: false, // hidden until an admin has checked it
          sourceType: ev?.kind === "MANUFACTURER_CONFIRMATION" ? "MANUFACTURER_CONFIRMATION" : url ? "OFFICIAL_WEBSITE" : "MANUAL",
          sourceRef: ev ? [EVIDENCE_LABEL[ev.kind], ev.title || ev.quote].filter(Boolean).join(": ").slice(0, 500) : null,
          sourceUrl: url,
          officialProductUrl: ev?.kind === "PRODUCT_PAGE" ? ev.url : null,
        },
        select: { id: true },
      });
      if (ev) await tx.fitmentEvidence.create({ data: evidenceRow(ev, line, row.id, actor) });
      await writeChanges(tx, row.id, [{ field: "created", oldValue: null, newValue: `${ref}: ${LINES[line].name}, ${bikeName(bikeOf(maker, bike))} (${years.label})` }], actor.id, note ?? "Added in admin");
      return row.id;
    }, TX_OPTS);
    return { ok: true, id: created, changes: 1, listingTextKept: false, autoUnpublished: [] };
  }

  const changes: ChangeRow[] = [];
  diff("manufacturer", cur.manufacturer.name, maker.name, changes);
  diff("modelName", cur.modelName, data.modelName, changes);
  diff("variant", cur.variant, data.variant, changes);
  diff("yearLabel", cur.yearLabel, data.yearLabel, changes);
  diff("adminNotes", cur.adminNotes, data.adminNotes, changes);
  if (!changes.length) return { ok: true, id: cur.id, changes: 0, listingTextKept: false, autoUnpublished: [] };

  let listingTextKept = false;
  const autoUnpublished = await db.$transaction(async (tx) => {
    await tx.performanceFitment.update({ where: { id: cur.id }, data });
    const l = cur.listingProduct;
    if (l && bikeChanged) {
      // text that still is the generated text follows the record; text written by hand is kept
      const onStore = cur.evidence.some((e) => e.kind === "PRODUCT_PAGE" && supportsLine(e, line));
      const before = listingText(line, bikeOf(cur.manufacturer, cur), onStore);
      const after = listingText(line, bikeOf(maker, bike), onStore);
      const patch: Prisma.ProductUpdateInput = {};
      if (l.name === before.name) patch.name = after.name;
      if (l.shortDescription === before.shortDescription) patch.shortDescription = after.shortDescription;
      if (l.description === before.description) patch.description = after.description;
      if (JSON.stringify(l.specs) === JSON.stringify(before.specs)) patch.specs = after.specs;
      listingTextKept = Object.keys(patch).length < 4;
      if (Object.keys(patch).length) await tx.product.update({ where: { id: l.id }, data: patch });
      if (patch.name) changes.push({ field: "listingProduct", oldValue: l.name, newValue: after.name });
      await syncBikeLink(tx, l.id, cur.motorcycleId, { ...data, sourceUrl: cur.sourceUrl });
    }
    await writeChanges(tx, cur.id, changes, actor.id, note);
    return enforcePublishRules(tx, [cur.id], { userId: actor.id, note: "record edited" });
  }, TX_OPTS);
  return { ok: true, id: cur.id, changes: changes.length, listingTextKept, autoUnpublished };
}

/** Keeps the listing's imported Shop by Bike link on the record's motorcycle. A link added by hand is never touched. */
async function syncBikeLink(tx: Tx, listingId: string, oldMotoId: string | null, f: { motorcycleId: string | null; yearFrom: number | null; yearTo: number | null; years: number[]; variant: string | null; sourceUrl: string | null }) {
  if (oldMotoId && oldMotoId !== f.motorcycleId) await tx.compatibility.deleteMany({ where: { productId: listingId, motorcycleId: oldMotoId, source: "IMPORTED" } });
  if (!f.motorcycleId) return;
  const link = { yearFrom: f.yearFrom, yearTo: f.yearTo, years: f.years, notes: f.variant, verified: false };
  const key = { productId: listingId, motorcycleId: f.motorcycleId };
  const have = await tx.compatibility.findUnique({ where: { productId_motorcycleId: key }, select: { source: true } });
  if (!have) await tx.compatibility.create({ data: { ...key, ...link, source: "IMPORTED", sourceUrl: f.sourceUrl } });
  else if (have.source === "IMPORTED") await tx.compatibility.update({ where: { productId_motorcycleId: key }, data: link });
}

async function familyId(db: Db, line: FuelxLine): Promise<string> {
  const hit = await db.product.findUnique({ where: { sku: LINES[line].familySku }, select: { id: true } });
  if (hit) return hit.id;
  const category = await ensureEcuCategory(db);
  if (!category) throw new Error("The ECU & Fuel Management category could not be prepared.");
  return (await ensureFuelxFamilies(db, category.id))[line];
}

/** ADMIN + STAFF. Prepares the DRAFT listing of a record that has none: no price, no approval, no photo. */
export async function createFuelxListing(db: Db, id: string, actor: Actor): Promise<{ ok: true; sku: string } | Fail> {
  const f = await db.performanceFitment.findFirst({
    where: { id, ...FX },
    include: { manufacturer: { select: { name: true, slug: true } }, evidence: { select: { kind: true, url: true } } },
  });
  if (!f || !isFuelxLine(f.productLine)) return fail(NOT_FOUND);
  if (f.listingProductId) return fail("This record already has a listing.");
  if (!f.ref) return fail("This record has no reference number, so no SKU can be made for its listing.");
  const line = f.productLine;
  const cfg = LINES[line];
  const [category, brand] = await Promise.all([ensureEcuCategory(db), db.brand.findUnique({ where: { slug: RACE_DYNAMICS.brandSlug }, select: { id: true } })]);
  if (!category || !brand) return fail("The Race Dynamics brand or the ECU & Fuel Management category is missing.");
  const bike = bikeOf(f.manufacturer, f);
  const text = listingText(line, bike, f.evidence.some((e) => e.kind === "PRODUCT_PAGE" && supportsLine(e, line)));
  const sku = `${cfg.listingSkuPrefix}${f.ref.replace(cfg.refPrefix, "")}`;
  const base = fuelxListingSlug(line, bike);
  await db.$transaction(async (tx) => {
    const taken = await tx.product.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
    const p = await tx.product.create({
      data: { ...text, slug: uniqueSlug(base, new Set(taken.map((t) => t.slug))), sku, price: 0, priceApproved: false, stock: 0, status: "DRAFT", isSample: false, tags: ["fuelx", `fuelx-${cfg.key}`, FUELX.collectionTag], categoryId: category.id, brandId: brand.id },
      select: { id: true },
    });
    // the condition stops a second click from linking two listings
    const { count } = await tx.performanceFitment.updateMany({ where: { id: f.id, listingProductId: null }, data: { listingProductId: p.id } });
    if (count !== 1) throw new Error("The listing was created by someone else at the same time.");
    await syncBikeLink(tx, p.id, null, f);
    await writeChanges(tx, f.id, [{ field: "listingProduct", oldValue: null, newValue: `${sku}: ${text.name}` }], actor.id, "Draft listing created in admin");
  }, TX_OPTS);
  return { ok: true, sku };
}

// ─────────────────────────────── Status, price, publishing, archive (one step, used for single records and bulk)

const opSelect = {
  id: true,
  productLine: true,
  modelName: true,
  yearLabel: true,
  status: true,
  isActive: true,
  sourceType: true,
  sourceRef: true,
  sourceUrl: true,
  lastVerifiedAt: true,
  manufacturer: { select: { name: true } },
  evidence: { select: { kind: true, url: true, title: true, quote: true } },
  listingProduct: { select: { id: true, sku: true, price: true, priceApproved: true, status: true, isActive: true } },
} satisfies Prisma.PerformanceFitmentSelect;
type OpRow = Prisma.PerformanceFitmentGetPayload<{ select: typeof opSelect }>;
type Outcome = { skip: string } | { changes: number };
type Op = FuelxBulkInput["op"];

const PROOF_ORDER = ["PRODUCT_PAGE", "MANUFACTURER_CONFIRMATION", "INSTALLATION_MANUAL"];

async function applyStatus(tx: Tx, r: OpRow, status: FuelxStatusInput["status"], actor: Actor, note: string | null): Promise<Outcome> {
  if (r.status === status) return { changes: 0 };
  // setting AND removing a verification are both the admin's decision
  if ((status === "OFFICIALLY_VERIFIED" || r.status === "OFFICIALLY_VERIFIED") && !isApprover(actor)) return { skip: FUELX_ADMIN_ONLY };
  const changes: ChangeRow[] = [];
  const data: Prisma.PerformanceFitmentUpdateInput = { status, onespotEditedAt: new Date() };
  diff("status", r.status, status, changes);
  if (status === "OFFICIALLY_VERIFIED") {
    const proof = r.evidence.filter((e) => supportsLine(e, r.productLine)).sort((a, b) => PROOF_ORDER.indexOf(a.kind) - PROOF_ORDER.indexOf(b.kind))[0];
    if (!proof) return { skip: `No evidence proves ${LINES[r.productLine].name} for this motorcycle. Add the official product page, the official manual or the manufacturer's confirmation first` };
    const now = new Date();
    const sourceType = proof.kind === "MANUFACTURER_CONFIRMATION" ? "MANUFACTURER_CONFIRMATION" : "OFFICIAL_WEBSITE";
    const sourceRef = [EVIDENCE_LABEL[proof.kind], proof.title || proof.quote].filter(Boolean).join(": ").slice(0, 500);
    Object.assign(data, { sourceType, sourceRef, sourceUrl: proof.url, lastVerifiedAt: now, verifiedBy: { connect: { id: actor.id } } });
    diff("sourceType", r.sourceType, sourceType, changes);
    diff("sourceRef", r.sourceRef, sourceRef, changes);
    diff("sourceUrl", r.sourceUrl, proof.url, changes);
    diff("lastVerifiedAt", r.lastVerifiedAt, now, changes);
  }
  await tx.performanceFitment.update({ where: { id: r.id }, data });
  await writeChanges(tx, r.id, changes, actor.id, note);
  return { changes: changes.length };
}

async function applyPrice(tx: Tx, r: OpRow, next: { price: number; priceApproved: boolean }, actor: Actor, note: string | null): Promise<Outcome> {
  const l = r.listingProduct;
  if (!l) return { skip: NO_LISTING };
  if (l.price === next.price && l.priceApproved === next.priceApproved) return { changes: 0 };
  await logPriceChanges(tx, { productId: l.id, before: { price: l.price, priceApproved: l.priceApproved }, after: next, userId: actor.id, note: note ?? "FuelX admin" });
  await tx.product.update({ where: { id: l.id }, data: next });
  const changes: ChangeRow[] = [];
  diff("onespotPrice", l.price || null, next.price || null, changes);
  diff("priceApproved", l.priceApproved, next.priceApproved, changes);
  await writeChanges(tx, r.id, changes, actor.id, `Listing ${l.sku}${note ? `: ${note}` : ""}`);
  return { changes: changes.length };
}

async function applyArchive(tx: Tx, r: OpRow, archived: boolean, actor: Actor, note: string | null): Promise<Outcome> {
  const l = r.listingProduct;
  let n = 0;
  if (l && archived && l.status !== "ARCHIVED") {
    await setProductStatus(tx, l, "ARCHIVED", r.id, { userId: actor.id, note });
    n++;
  }
  if (l && !archived && l.status === "ARCHIVED") {
    await setProductStatus(tx, l, "DRAFT", r.id, { userId: actor.id, note });
    await tx.product.update({ where: { id: l.id }, data: { isActive: true } });
    n++;
  }
  if (r.isActive === archived) {
    await tx.performanceFitment.update({ where: { id: r.id }, data: { isActive: !archived, onespotEditedAt: new Date() } });
    await writeChanges(tx, r.id, [{ field: "isActive", oldValue: String(archived), newValue: String(!archived) }], actor.id, note ?? (archived ? "Archived" : "Shown to customers"));
    n++;
  }
  return { changes: n };
}

async function applyPublish(tx: Tx, r: OpRow, publish: boolean, actor: Actor, note: string | null): Promise<Outcome> {
  const l = r.listingProduct;
  if (!l) return { skip: NO_LISTING };
  if (!publish && l.status !== "PUBLISHED") return { changes: 0 };
  if (publish) {
    const check = await getPublishCheck(tx, r.id);
    if (!check.ok) return { skip: check.reasons.join("; ") };
    if (l.status === "PUBLISHED" && l.isActive) return { changes: 0 };
  }
  await setProductStatus(tx, l, publish ? "PUBLISHED" : "DRAFT", r.id, { userId: actor.id, note: `Listing ${l.sku}${note ? `: ${note}` : ""}` });
  return { changes: 1 };
}

function applyOp(tx: Tx, r: OpRow, op: Op, actor: Actor, note: string | null): Promise<Outcome> | Outcome {
  if (op.kind === "status") return applyStatus(tx, r, op.status, actor, note);
  if (!isApprover(actor)) return { skip: FUELX_ADMIN_ONLY };
  const l = r.listingProduct;
  switch (op.kind) {
    case "price": {
      const price = op.price ?? 0;
      // a changed price loses its approval unless the admin approves the new one now
      return applyPrice(tx, r, { price, priceApproved: price > 0 && (op.approve || (price === l?.price && l.priceApproved)) }, actor, note);
    }
    case "approve":
      if (l && op.approved && !(l.price > 0)) return { skip: "Set an Onespot price before approving it" };
      return applyPrice(tx, r, { price: l?.price ?? 0, priceApproved: op.approved }, actor, note);
    case "publish":
      return applyPublish(tx, r, op.publish, actor, note);
    case "archive":
      return applyArchive(tx, r, op.archived, actor, note);
  }
}

async function single(db: Db, id: string, op: Op, actor: Actor, note: string, reason: string): Promise<Changed | Fail> {
  return db.$transaction(async (tx) => {
    const r = await tx.performanceFitment.findFirst({ where: { id, ...FX }, select: opSelect });
    if (!r) return fail(NOT_FOUND);
    const o = await applyOp(tx, r, op, actor, note || null);
    if ("skip" in o) return { ...fail(op.kind === "publish" && op.publish ? `Cannot publish: ${o.skip}` : o.skip), ...(op.kind === "publish" && op.publish ? { reasons: o.skip.split("; ") } : {}) };
    const autoUnpublished = o.changes && op.kind !== "publish" ? await enforcePublishRules(tx, [id], { userId: actor.id, note: reason }) : [];
    return { ok: true as const, changes: o.changes, autoUnpublished };
  }, TX_OPTS);
}

/** ADMIN + STAFF, but only an admin can set or remove "Officially verified". */
export const setFuelxStatus = (db: Db, id: string, i: FuelxStatusInput, actor: Actor) => single(db, id, { kind: "status", status: i.status }, actor, i.note, `status changed to ${FITMENT_STATUS_LABEL[i.status]}`);
/** ADMIN only. */
export const setFuelxPrice = (db: Db, id: string, i: ListingPriceInput, actor: Actor) => single(db, id, { kind: "price", price: i.price, approve: i.approve }, actor, i.note, "price changed");
/** ADMIN only. */
export const setFuelxApproval = (db: Db, id: string, i: ListingApprovalInput, actor: Actor) => single(db, id, { kind: "approve", approved: i.approved }, actor, i.note, "price approval changed");
/** ADMIN only. Publishing runs the shared gate inside the same transaction. */
export const setFuelxPublished = (db: Db, id: string, i: ListingPublishInput, actor: Actor) => single(db, id, { kind: "publish", publish: i.publish }, actor, i.note, "publish state changed");
/** ADMIN only. Archiving hides the record and takes its listing off sale; showing it again makes the listing a draft. */
export const setFuelxArchived = (db: Db, id: string, i: FuelxArchiveInput, actor: Actor) => single(db, id, { kind: "archive", archived: i.archived }, actor, i.note, "archived or shown again");

export type BulkSkip = { id: string; label: string; reason: string };
export type FuelxBulkResult = { updated: number; unchanged: number; skipped: BulkSkip[]; autoUnpublished: AutoUnpublished[] };

/** ADMIN only. All rows in one transaction: a technical error changes nothing; rows that fail a rule are skipped and listed. */
export async function bulkFuelx(db: Db, input: FuelxBulkInput, actor: Actor): Promise<({ ok: true } & FuelxBulkResult) | Fail> {
  const no = denied(actor);
  if (no) return no;
  let where: Prisma.PerformanceFitmentWhereInput;
  if (input.match) {
    where = fuelxWhere(input.match.filters, input.match.filters.dup ? openIds(await findPairs(db, "fuelx")) : []);
    const now = await db.performanceFitment.count({ where });
    if (now !== input.match.expected) return fail(`The filter now matches ${now} records, not the ${input.match.expected} you confirmed. Nothing was changed. Check the list and try again.`);
  } else where = { id: { in: [...new Set(input.ids ?? [])] }, ...FX };

  const out: FuelxBulkResult = { updated: 0, unchanged: 0, skipped: [], autoUnpublished: [] };
  const found = new Set<string>();
  await db.$transaction(async (tx) => {
    const rows = await tx.performanceFitment.findMany({ where, select: opSelect, orderBy: ORDER, take: FUELX_BULK_MAX });
    const touched: string[] = [];
    for (const r of rows) {
      found.add(r.id);
      const o = await applyOp(tx, r, input.op, actor, `Bulk change${input.note ? `: ${input.note}` : ""}`);
      if ("skip" in o) out.skipped.push({ id: r.id, label: `${LINES[r.productLine].name}: ${r.manufacturer.name} ${r.modelName} (${r.yearLabel})`, reason: o.skip });
      else if (o.changes) {
        out.updated++;
        touched.push(r.id);
      } else out.unchanged++;
    }
    if (input.op.kind !== "publish") out.autoUnpublished = await enforcePublishRules(tx, touched, { userId: actor.id, note: "bulk change" });
  }, TX_OPTS);
  for (const missing of (input.ids ?? []).filter((i) => !found.has(i))) out.skipped.push({ id: missing, label: missing, reason: "Not a FuelX record" });
  return { ok: true, ...out };
}

// ─────────────────────────────── Photos

/** Photo permission per product line, plus the recorded permission of the official source. */
export async function getFuelxImageState(db: Db) {
  const source = await db.catalogueSource.findUnique({ where: { key: RACE_DYNAMICS_SOURCE_KEY }, select: { imagesAuthorized: true, authorizationNote: true, authorizedAt: true, authorizedBy: { select: { name: true } } } });
  const lines = await Promise.all(
    FUELX.lines.map(async (line) => {
      const mine = { product: { powertronicListing: { is: { productLine: line } } } } satisfies Prisma.ProductImageWhereInput;
      const [groups, listings, withPhoto, distinct] = await Promise.all([
        db.productImage.groupBy({ by: ["permission"], where: mine, _count: { _all: true } }),
        db.performanceFitment.count({ where: { productLine: line, NOT: { listingProductId: null } } }),
        db.performanceFitment.count({ where: { productLine: line, listingProduct: { is: { images: { some: { permission: "UPLOADED" } } } } } }),
        db.productImage.findMany({ where: { ...mine, sourceUrl: { not: null } }, distinct: ["sourceUrl"], select: { id: true } }),
      ]);
      const n = (p: string) => groups.find((g) => g.permission === p)?._count._all ?? 0;
      const total = groups.reduce((a, g) => a + g._count._all, 0);
      return { line, listings, withPhoto, distinct: distinct.length, total, pending: total - n("AUTHORIZED") - n("UPLOADED") - n("SOURCE_REFERENCE"), held: n("SOURCE_REFERENCE"), authorized: n("AUTHORIZED"), uploaded: n("UPLOADED") };
    }),
  );
  return { source, lines };
}

/** Listings of one line that have an authorised photo waiting to be uploaded. */
export async function listingsToUpload(db: Db, line: FuelxLine): Promise<string[]> {
  const rows = await db.performanceFitment.findMany({ where: { productLine: line, listingProduct: { is: { images: { some: { permission: "AUTHORIZED" } } } } }, select: { listingProductId: true } });
  return rows.flatMap((r) => (r.listingProductId ? [r.listingProductId] : []));
}

// ─────────────────────────────── History

const FUELX_BATCH = { OR: [{ source: { is: { key: RACE_DYNAMICS_SOURCE_KEY } } }, { kind: { startsWith: "FUELX_" } }] } satisfies Prisma.ImportBatchWhereInput;

export const listFuelxBatches = (db: Db, take = 50) =>
  db.importBatch.findMany({ where: FUELX_BATCH, orderBy: { startedAt: "desc" }, take, include: { user: { select: { name: true } }, _count: { select: { logs: true } } } });

export const getFuelxBatch = (db: Db, id: string) =>
  db.importBatch.findFirst({
    where: { AND: [{ id }, FUELX_BATCH] },
    include: { user: { select: { name: true } }, logs: { orderBy: { createdAt: "asc" }, take: 500 }, _count: { select: { logs: true } } },
  });

export const FUELX_FEEDS = {
  verification: ["created", "status", "evidence", "sourceType", "sourceUrl", "lastVerifiedAt", DUPLICATE_REVIEW_FIELD],
  price: ["onespotPrice", "priceApproved", "listingStatus", "officialMrp"],
} as const;

export const listFuelxChanges = (db: Db, feed: "all" | keyof typeof FUELX_FEEDS, take = 100) =>
  db.performanceFitmentChange.findMany({
    where: { fitment: FX, ...(feed === "all" ? {} : { field: { in: [...FUELX_FEEDS[feed]] } }) },
    orderBy: { createdAt: "desc" },
    take,
    include: { user: { select: { name: true } }, fitment: { select: { id: true, productLine: true, modelName: true, variant: true, yearLabel: true, manufacturer: { select: { name: true } } } } },
  });
