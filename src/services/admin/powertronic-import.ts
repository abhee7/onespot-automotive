// Race Dynamics PowerTRONIC data engine: catalogue bootstrap, source-dataset import, opt-in official
// verification and the admin CSV import. No "server-only": used by Next server code AND the CLI
// (scripts/powertronic/import.ts). Every function takes the PrismaClient to use.
//
// Rules:
// - Source-document rows are never presented as verified; imports never touch status / price / verification
//   fields of an existing row, and rows an admin edited (onespotEditedAt) are skipped entirely.
// - A dataset record belongs to the fitment with the same ref; only when the ref is unknown is it matched by
//   manufacturer + model + variant + years. So a row an admin renamed, or whose manufacturer slug changed, is found
//   again instead of being created twice. (dedupeKey, the database's own uniqueness key, contains the slug.)
// - Every change writes a PerformanceFitmentChange; every run writes an ImportBatch (kind POWERTRONIC_IMPORT).
import type { PerformanceFitment, Prisma, PrismaClient } from "../../generated/prisma/client";
import { FITMENT_SOURCE_TYPES, FITMENT_STATUSES, POWERTRONIC, type FitmentSourceTypeValue, type FitmentStatusValue } from "../../lib/powertronic/constants";
import { FITMENT_CSV_READ_ONLY_COLUMNS, parseFitmentCsv, splitCsvList, type FitmentCsvColumn, type FitmentCsvRow } from "../../lib/powertronic/csv";
import { findDuplicateCandidates, fitmentKey, parseYearLabel } from "../../lib/powertronic/years";
import {
  ECU_GENERATION_STATUSES,
  isGenerationProofUrl,
  MRP_VERIFICATIONS,
  PROVEN_GENERATION_STATUSES,
  type EcuGenerationStatusValue,
  type MrpVerificationValue,
} from "../../validations/powertronic-matching";
import { finishBatch, startBatch, writeLogs, type LogInput } from "./catalogue/logs";
import { ensureEcuCategory } from "./ecu-category";
import { enforcePublishRules, nextAdminRef, type AutoUnpublished } from "./powertronic-gate";
import { logPriceChanges } from "./pricing";

// ───────────────────────────────────────────── types

export type DatasetRecord = {
  ref: string;
  manufacturer: string;
  manufacturerSlug: string;
  model: string;
  variant: string | null;
  yearLabel: string;
  referenceMrp: number | null;
  status?: string;
  sourceType?: string;
};

export type PowertronicDataset = {
  source: { type?: string; ref: string; file?: string };
  records: DatasetRecord[];
  accessories?: { ref: string; name: string; referenceMrp: number | null }[];
};

export type MotorcycleLink = { ref: string; motorcycleSlug: string; reason: string };

export type ImportFailure = { ref?: string; line?: number; error: string };

export type ImportReport = {
  batchId: string | null;
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  skippedEdited: number;
  failed: ImportFailure[];
  duplicateCandidatePairs: number;
  linkedToMotorcycles: number;
  manufacturers: { created: string[]; reused: { name: string; as: string }[] };
  warnings: string[];
  /** published listings taken off sale because the new data no longer allows them */
  autoUnpublished: AutoUnpublished[];
};

export type CatalogResult = {
  productId: string | null;
  brandId: string | null;
  categoryId: string | null;
  accessoryIds: string[];
  /** human-readable list of rows created (or that would be created in a dry run) */
  created: string[];
};

export type OfficialResult = "official_match" | "official_model_only" | "not_found" | "contradicted";

export type OfficialMatch = {
  manufacturer: string;
  model: string;
  yearLabel: string;
  variant?: string | null;
  result: OfficialResult;
  officialModel?: string | null;
  url?: string | null;
  officialPriceInr?: number | null;
  note?: string | null;
};

export type OfficialVerificationFile = { checkedAt: string; matches: OfficialMatch[] };

export type VerificationReport = {
  batchId: string | null;
  dryRun: boolean;
  total: number;
  updated: number;
  unchanged: number;
  skippedEdited: number;
  verified: number;
  markedUnsupported: number;
  failed: ImportFailure[];
  byResult: Record<string, number>;
  autoUnpublished: AutoUnpublished[];
};

type ChangeRow = { field: string; oldValue: string | null; newValue: string | null; note?: string };

const OFFICIAL_NOTE = "Official verification (Agent 2 web check)";
const OFFICIAL_DOMAINS = ["racedynamics.com", "powertronicecu.com"];

// ───────────────────────────────────────────── small helpers

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const str = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.join(",") : String(v));
const sameArr = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameDate = (a: Date | null, b: Date | null) => (a ? a.getTime() : null) === (b ? b.getTime() : null);
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
/** Identity of a bike record that survives a change of the manufacturer's slug. */
const bikeKey = (manufacturerId: string, model: string, variant: string | null | undefined, yearLabel: string) => fitmentKey(manufacturerId, model, variant, yearLabel);
const byBike = <T extends { manufacturerId: string; modelName: string; variant: string | null; yearLabel: string }>(rows: T[]) =>
  new Map(rows.map((r) => [bikeKey(r.manufacturerId, r.modelName, r.variant, r.yearLabel), r]));

const EDITED_DURING_RUN = "Changed in the admin while this import was running — not touched, run the import again";
/** Writes a row only if nobody changed it since it was read; `onespotEditedAt: null` also keeps importers off admin-edited rows. */
async function updateIfUnchanged(tx: Prisma.TransactionClient, where: { id: string; updatedAt: Date; onespotEditedAt?: null }, data: Prisma.PerformanceFitmentUncheckedUpdateManyInput) {
  const { count } = await tx.performanceFitment.updateMany({ where, data });
  if (count !== 1) throw new Error(EDITED_DURING_RUN);
}

const yesNoStr = (b: boolean) => (b ? "yes" : "no");

export function slugifyManufacturer(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Source names that map onto an existing MotorcycleBrand under another slug. */
const MANUFACTURER_ALIASES: Record<string, string> = {
  bmw: "bmw-motorrad",
  "hero-motocorp": "hero",
  harley: "harley-davidson",
  "tvs-motor": "tvs",
  "tvs-motor-company": "tvs",
  "royal-enfield-motors": "royal-enfield",
};

type ManRow = { id: string; name: string; slug: string };

/** Finds an existing manufacturer by slug, display name, heading (e.g. "ROYAL ENFIELD") or alias. */
export function matchManufacturer<T extends ManRow>(rows: T[], nameOrSlug: string): T | null {
  const slug = slugifyManufacturer(nameOrSlug);
  const target = MANUFACTURER_ALIASES[slug] ?? slug;
  const lower = nameOrSlug.trim().toLowerCase();
  return (
    rows.find((r) => r.slug === target) ??
    rows.find((r) => r.slug === slug) ??
    rows.find((r) => r.name.toLowerCase() === lower) ??
    rows.find((r) => slugifyManufacturer(r.name) === target) ??
    null
  );
}

export function isOfficialUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith("." + d));
  } catch {
    return false;
  }
}

function appendNote(existing: string | null, line: string): string | null {
  if (existing && existing.includes(line)) return existing;
  return existing ? `${existing}\n${line}` : line;
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// ───────────────────────────────────────────── catalogue bootstrap

const PRODUCT_SHORT = "Piggyback ECU by Race Dynamics. Compatibility and price depend on your motorcycle.";
const PRODUCT_LONG =
  "Race Dynamics PowerTRONIC is a piggyback ECU. Whether it suits your motorcycle, and the price, depend on your motorcycle's make, model and year. Contact Onespot Automotive and our team will confirm the exact fitment for your bike before you order.";
const ACCESSORY_SHORT = "Accessory for the Race Dynamics PowerTRONIC ECU.";
const ACCESSORY_LONG = "Accessory for the Race Dynamics PowerTRONIC ECU. Contact Onespot Automotive and our team will confirm whether it suits your motorcycle and setup before you order.";
const SOURCE_NAME = "Race Dynamics (owner reference document)";

function accessoryMrp(dataset: PowertronicDataset | undefined, name: string): number | null {
  const n = name.toLowerCase();
  const hit = dataset?.accessories?.find((a) => n.includes(a.name.toLowerCase()));
  return hit?.referenceMrp ?? null;
}

/**
 * Creates (once) the Race Dynamics brand, the ECU & Fuel Management subcategory (INACTIVE until it has
 * published products), the PowerTRONIC ECU product and its two accessories, all
 * DRAFT with price 0 / unapproved. Existing rows are never renamed or re-described; un-edited accessories only
 * get their source reference MRP refreshed.
 */
export async function ensurePowertronicCatalog(db: PrismaClient, opts: { dryRun?: boolean; dataset?: PowertronicDataset } = {}): Promise<CatalogResult> {
  const dry = !!opts.dryRun;
  const created: string[] = [];

  let brand = await db.brand.findFirst({
    where: { OR: [{ slug: POWERTRONIC.brandSlug }, { name: { equals: POWERTRONIC.brandName, mode: "insensitive" } }] },
    select: { id: true },
  });
  if (!brand) {
    created.push(`Brand "${POWERTRONIC.brandName}"`);
    if (!dry) {
      const max = await db.brand.aggregate({ _max: { sortOrder: true } });
      brand = await db.brand.create({
        data: {
          name: POWERTRONIC.brandName,
          slug: POWERTRONIC.brandSlug,
          website: "https://racedynamics.com/",
          logoUrl: null,
          isSample: false,
          isActive: true,
          sortOrder: (max._max.sortOrder ?? 0) + 10,
        },
        select: { id: true },
      });
    }
  }

  // hidden until it has published products: ensureEcuCategory never activates it here
  let category = await ensureEcuCategory(db, { dryRun: true });
  if (!category) created.push(`Category "${POWERTRONIC.categoryName}" (inactive)`);
  if (!dry) category = await ensureEcuCategory(db);
  const products = [
    { sku: POWERTRONIC.productSku, slug: POWERTRONIC.productSlug, name: `Race Dynamics ${POWERTRONIC.productName}`, short: PRODUCT_SHORT, long: PRODUCT_LONG, sourcePrice: null as number | null },
    ...POWERTRONIC.accessories.map((a) => ({
      sku: a.sku,
      slug: a.slug,
      name: `Race Dynamics ${a.name}`,
      short: ACCESSORY_SHORT,
      long: ACCESSORY_LONG,
      sourcePrice: accessoryMrp(opts.dataset, a.name),
    })),
  ];

  const ids: (string | null)[] = [];
  for (const p of products) {
    const existing = await db.product.findFirst({
      where: { OR: [{ sku: p.sku }, { slug: p.slug }] },
      select: { id: true, onespotEditedAt: true, sourcePrice: true },
    });
    if (existing) {
      ids.push(existing.id);
      // reference MRP is source data; refresh it only on un-edited accessories
      if (!dry && !existing.onespotEditedAt && p.sourcePrice !== null && existing.sourcePrice !== p.sourcePrice) {
        await db.product.update({ where: { id: existing.id }, data: { sourcePrice: p.sourcePrice, sourceCurrency: "INR" } });
      }
      continue;
    }
    created.push(`Product "${p.name}" (${p.sku}, DRAFT)`);
    if (dry || !category) {
      ids.push(null);
      continue;
    }
    const row = await db.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        shortDescription: p.short,
        description: p.long,
        price: 0,
        priceApproved: false,
        stock: 0,
        isSample: false,
        isFeatured: false,
        status: "DRAFT",
        categoryId: category.id,
        brandId: brand?.id ?? null,
        sourceName: SOURCE_NAME,
        sourcePrice: p.sourcePrice,
        sourceCurrency: p.sourcePrice !== null ? "INR" : null,
      },
      select: { id: true },
    });
    ids.push(row.id);
  }

  return {
    productId: ids[0],
    brandId: brand?.id ?? null,
    categoryId: category?.id ?? null,
    accessoryIds: ids.slice(1).filter((x): x is string => !!x),
    created,
  };
}

// ───────────────────────────────────────────── manufacturers

type ResolvedMan = { id: string | null; name: string; slug: string; created: boolean };

async function resolveManufacturers(
  db: PrismaClient,
  wanted: { name: string; slug: string }[],
  dry: boolean,
): Promise<{ map: Map<string, ResolvedMan>; created: string[]; reused: { name: string; as: string }[] }> {
  const rows = await db.motorcycleBrand.findMany({ select: { id: true, name: true, slug: true } });
  const map = new Map<string, ResolvedMan>();
  const created: string[] = [];
  const reused: { name: string; as: string }[] = [];
  for (const w of wanted) {
    if (map.has(w.slug)) continue;
    const hit = matchManufacturer(rows, w.slug) ?? matchManufacturer(rows, w.name);
    if (hit) {
      map.set(w.slug, { id: hit.id, name: hit.name, slug: hit.slug, created: false });
      reused.push({ name: w.name, as: `${hit.name} (${hit.slug})` });
      continue;
    }
    const slug = slugifyManufacturer(w.slug || w.name);
    created.push(`${w.name} (${slug})`);
    if (dry) {
      map.set(w.slug, { id: null, name: w.name, slug, created: true });
      continue;
    }
    // isActive true is safe: Shop by Bike hides manufacturers without active motorcycles
    const row = await db.motorcycleBrand.create({ data: { name: w.name, slug, isActive: true, sortOrder: 100 }, select: { id: true, name: true, slug: true } });
    rows.push(row);
    map.set(w.slug, { id: row.id, name: row.name, slug: row.slug, created: true });
  }
  return { map, created, reused };
}

// ───────────────────────────────────────────── source dataset import

type Plan =
  | { kind: "create"; rec: DatasetRecord; data: CreateData }
  | { kind: "update"; rec: DatasetRecord; prev: PerformanceFitment; data: Record<string, unknown>; changes: ChangeRow[] }
  | { kind: "unchanged"; rec: DatasetRecord; prev: PerformanceFitment }
  | { kind: "skippedEdited"; rec: DatasetRecord; id: string };

type CreateData = {
  ref: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  yearFrom: number | null;
  yearTo: number | null;
  years: number[];
  referenceMrp: number | null;
  status: FitmentStatusValue;
  sourceType: FitmentSourceTypeValue;
  sourceRef: string;
  dedupeKey: string;
  manufacturerSlug: string;
  motorcycleId: string | null;
};

/**
 * Upserts one PerformanceFitment per dataset record. New rows start unverified with no Onespot price.
 * Existing rows (matched by ref, then by bike): edited ones are skipped and never created again; others get only
 * source-derived fields refreshed (bike name and years, ref, referenceMrp, sourceRef, motorcycle link when `links` is
 * given). A record that was already verified is not turned into another bike: that is reported as a failure.
 */
export async function importDataset(
  db: PrismaClient,
  dataset: PowertronicDataset,
  opts: { dryRun?: boolean; links?: MotorcycleLink[]; userId?: string | null; catalog?: CatalogResult } = {},
): Promise<ImportReport> {
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const report: ImportReport = {
    batchId: null,
    dryRun: dry,
    total: dataset.records.length,
    created: 0,
    updated: 0,
    unchanged: 0,
    skippedEdited: 0,
    failed: [],
    duplicateCandidatePairs: 0,
    linkedToMotorcycles: 0,
    manufacturers: { created: [], reused: [] },
    warnings: [],
    autoUnpublished: [],
  };

  const catalog = opts.catalog ?? (await ensurePowertronicCatalog(db, { dryRun: dry, dataset }));
  if (!catalog.productId && !dry) throw new Error("PowerTRONIC product could not be created");

  const wanted = [...new Map(dataset.records.map((r) => [r.manufacturerSlug, { name: r.manufacturer, slug: r.manufacturerSlug }])).values()];
  const mans = await resolveManufacturers(db, wanted, dry);
  report.manufacturers = { created: mans.created, reused: mans.reused };

  // motorcycle links (explicit, reviewed list)
  const linkByRef = new Map<string, MotorcycleLink>();
  for (const l of opts.links ?? []) {
    if (linkByRef.has(l.ref)) report.warnings.push(`Link file lists ${l.ref} more than once; using the first entry`);
    else linkByRef.set(l.ref, l);
  }
  const motoRows = linkByRef.size
    ? await db.motorcycle.findMany({ where: { slug: { in: [...new Set([...linkByRef.values()].map((l) => l.motorcycleSlug))] } }, select: { id: true, slug: true, brandId: true } })
    : [];
  const motoBySlug = new Map(motoRows.map((m) => [m.slug, m]));
  const slugById = new Map(motoRows.map((m) => [m.id, m.slug]));
  const knownRefs = new Set(dataset.records.map((r) => r.ref));
  for (const ref of linkByRef.keys()) if (!knownRefs.has(ref)) report.warnings.push(`Link file references unknown record ${ref}`);

  const existing: PerformanceFitment[] = catalog.productId ? await db.performanceFitment.findMany({ where: { productId: catalog.productId } }) : [];
  const existingByRef = new Map(existing.filter((f) => f.ref).map((f) => [f.ref as string, f]));
  const existingByBike = byBike(existing);
  if (existing.length) {
    const extraSlugs = existing.map((f) => f.motorcycleId).filter((id): id is string => !!id && !slugById.has(id));
    if (extraSlugs.length) for (const m of await db.motorcycle.findMany({ where: { id: { in: extraSlugs } }, select: { id: true, slug: true } })) slugById.set(m.id, m.slug);
  }

  // duplicate candidates (flagged, never merged)
  const dupInput = dataset.records.flatMap((r) => {
    try {
      return [{ id: r.ref, manufacturer: r.manufacturerSlug, model: r.model, variant: r.variant, years: parseYearLabel(r.yearLabel).years, yearLabel: r.yearLabel }];
    } catch {
      return [];
    }
  });
  report.duplicateCandidatePairs = findDuplicateCandidates(dupInput).length;

  const sourceRef = (rec: DatasetRecord) => `${dataset.source.ref} (${rec.ref})`;
  const seen = new Map<string, string>();
  const plans: Plan[] = [];

  for (const rec of dataset.records) {
    try {
      if (!rec.ref?.trim()) throw new Error("Missing ref");
      if (!rec.model?.trim()) throw new Error("Missing model");
      if (!rec.manufacturer?.trim() || !rec.manufacturerSlug?.trim()) throw new Error("Missing manufacturer");
      const parsed = parseYearLabel(rec.yearLabel ?? "");
      if (rec.referenceMrp !== null && rec.referenceMrp !== undefined && (!Number.isInteger(rec.referenceMrp) || rec.referenceMrp < 0)) {
        throw new Error(`Reference MRP must be a whole non-negative INR amount (got ${rec.referenceMrp})`);
      }
      const man = mans.map.get(rec.manufacturerSlug);
      if (!man) throw new Error(`Manufacturer "${rec.manufacturer}" could not be resolved`);
      const key = fitmentKey(man.slug, rec.model, rec.variant, rec.yearLabel);
      const dupOf = seen.get(key);
      if (dupOf) throw new Error(`Same manufacturer, model, variant and years as ${dupOf}`);
      seen.set(key, rec.ref);

      let motorcycleId: string | null = null;
      const link = linkByRef.get(rec.ref);
      if (link) {
        const moto = motoBySlug.get(link.motorcycleSlug);
        if (!moto) report.warnings.push(`${rec.ref}: linked motorcycle "${link.motorcycleSlug}" does not exist — left unlinked`);
        else if (moto.brandId !== man.id) report.warnings.push(`${rec.ref}: motorcycle "${link.motorcycleSlug}" belongs to another manufacturer — left unlinked`);
        else motorcycleId = moto.id;
      }

      const status = (FITMENT_STATUSES as readonly string[]).includes(rec.status ?? "") ? (rec.status as FitmentStatusValue) : "NEEDS_VERIFICATION";
      const referenceMrp = rec.referenceMrp ?? null;
      const sameBike = man.id ? existingByBike.get(bikeKey(man.id, rec.model, rec.variant, rec.yearLabel)) : undefined;
      const prev = existingByRef.get(rec.ref) ?? sameBike;
      if (prev && sameBike && prev.id !== sameBike.id && !prev.onespotEditedAt) throw new Error(`This bike already exists as ${sameBike.ref ?? sameBike.id}, but ${rec.ref} is stored as ${prev.modelName} (${prev.yearLabel}) — correct one of the records in the admin`);
      // the listing SKU is built from the ref, so a stored ref is never renumbered
      if (prev && prev.ref && prev.ref !== rec.ref) throw new Error(`This bike already exists as ${prev.ref}`);

      if (!prev) {
        plans.push({
          kind: "create",
          rec,
          data: {
            ref: rec.ref,
            modelName: rec.model.trim(),
            variant: rec.variant?.trim() || null,
            yearLabel: parsed.label,
            yearFrom: parsed.yearFrom,
            yearTo: parsed.yearTo,
            years: parsed.years,
            referenceMrp,
            status,
            sourceType: "SOURCE_DOCUMENT",
            sourceRef: sourceRef(rec),
            dedupeKey: key,
            manufacturerSlug: man.slug,
            motorcycleId,
          },
        });
        continue;
      }
      if (prev.onespotEditedAt) {
        plans.push({ kind: "skippedEdited", rec, id: prev.id });
        continue;
      }
      const data: Record<string, unknown> = {};
      const changes: ChangeRow[] = [];
      const diff = (field: string, oldV: unknown, newV: unknown, equal: boolean, oldS = str(oldV), newS = str(newV)) => {
        if (equal) return;
        data[field] = newV;
        changes.push({ field, oldValue: oldS, newValue: newS });
      };
      if (prev !== sameBike) {
        // same ref, but the source now describes the bike differently
        if (prev.status === "OFFICIALLY_VERIFIED" || (PROVEN_GENERATION_STATUSES as readonly string[]).includes(prev.generationStatus)) {
          throw new Error(`${rec.ref} was verified as ${prev.modelName} (${prev.yearLabel}) but the source now says ${rec.model} (${rec.yearLabel}) — check it in the admin`);
        }
        const variant = rec.variant?.trim() || null;
        diff("manufacturerId", prev.manufacturerId, man.id, prev.manufacturerId === man.id);
        diff("modelName", prev.modelName, rec.model.trim(), prev.modelName === rec.model.trim());
        diff("variant", prev.variant, variant, prev.variant === variant);
        diff("yearLabel", prev.yearLabel, parsed.label, prev.yearLabel === parsed.label);
      }
      diff("dedupeKey", prev.dedupeKey, key, prev.dedupeKey === key);
      diff("ref", prev.ref, rec.ref, prev.ref === rec.ref);
      diff("yearFrom", prev.yearFrom, parsed.yearFrom, prev.yearFrom === parsed.yearFrom);
      diff("yearTo", prev.yearTo, parsed.yearTo, prev.yearTo === parsed.yearTo);
      diff("years", prev.years, parsed.years, sameArr(prev.years, parsed.years));
      diff("referenceMrp", prev.referenceMrp, referenceMrp, prev.referenceMrp === referenceMrp);
      diff("sourceRef", prev.sourceRef, sourceRef(rec), prev.sourceRef === sourceRef(rec));
      if (opts.links) {
        diff(
          "motorcycleId",
          prev.motorcycleId,
          motorcycleId,
          prev.motorcycleId === motorcycleId,
          prev.motorcycleId ? (slugById.get(prev.motorcycleId) ?? prev.motorcycleId) : null,
          motorcycleId ? (slugById.get(motorcycleId) ?? motorcycleId) : null,
        );
      }
      plans.push(changes.length ? { kind: "update", rec, prev, data, changes } : { kind: "unchanged", rec, prev });
    } catch (e) {
      report.failed.push({ ref: rec.ref, error: errMsg(e) });
    }
  }

  for (const p of plans) {
    if (p.kind === "create" && p.data.motorcycleId) report.linkedToMotorcycles++;
    if (p.kind === "update" || p.kind === "unchanged") {
      const motorcycleId = p.kind === "update" && "motorcycleId" in p.data ? p.data.motorcycleId : p.prev.motorcycleId;
      if (motorcycleId) report.linkedToMotorcycles++;
    }
  }

  if (dry) {
    for (const p of plans) report[p.kind === "skippedEdited" ? "skippedEdited" : p.kind === "create" ? "created" : p.kind === "update" ? "updated" : "unchanged"]++;
    return report;
  }

  const productId = catalog.productId as string;
  const batch = await startBatch(db, "POWERTRONIC_IMPORT", { userId, total: dataset.records.length, notes: `PowerTRONIC dataset import: ${dataset.source.ref}` });
  report.batchId = batch.id;
  const logs: LogInput[] = [];
  const log = (level: LogInput["level"], action: string, message: string, data?: unknown) => logs.push({ level, action, message, data, productId, userId, batchId: batch.id });
  for (const m of mans.created) log("INFO", "MANUFACTURER_CREATE", `Created motorcycle manufacturer ${m}`);
  for (const c of catalog.created) log("INFO", "CATALOGUE_CREATE", `Created ${c}`);

  for (const p of plans) {
    try {
      if (p.kind === "create") {
        const man = mans.map.get(p.rec.manufacturerSlug)!;
        const { manufacturerSlug: _slug, ...fields } = p.data;
        void _slug;
        const row = await db.$transaction(async (tx) => {
          const f = await tx.performanceFitment.create({
            data: { ...fields, isActive: true, productId, manufacturerId: man.id as string },
            select: { id: true },
          });
          await tx.performanceFitmentChange.create({
            data: { fitmentId: f.id, field: "created", newValue: `${p.data.ref}: ${man.name} ${p.data.modelName} (${p.data.yearLabel})`, note: "Imported from source document", batchId: batch.id, userId },
          });
          return f;
        });
        report.created++;
        log("INFO", "FITMENT_CREATE", `${p.rec.ref} ${man.name} ${p.data.modelName} (${p.data.yearLabel}) created`, { fitmentId: row.id, ref: p.rec.ref });
      } else if (p.kind === "update") {
        await db.$transaction(async (tx) => {
          await updateIfUnchanged(tx, { id: p.prev.id, updatedAt: p.prev.updatedAt, onespotEditedAt: null }, p.data);
          await tx.performanceFitmentChange.createMany({
            data: p.changes.map((c) => ({ ...c, fitmentId: p.prev.id, note: "Re-import from source document", batchId: batch.id, userId })),
          });
          report.autoUnpublished.push(...(await enforcePublishRules(tx, [p.prev.id], { userId, note: "source re-import", batchId: batch.id })));
        });
        report.updated++;
        log("INFO", "FITMENT_UPDATE", `${p.rec.ref} updated: ${p.changes.map((c) => c.field).join(", ")}`, { fitmentId: p.prev.id, ref: p.rec.ref, changes: p.changes });
      } else if (p.kind === "skippedEdited") {
        report.skippedEdited++;
        log("WARN", "FITMENT_SKIP_EDITED", `${p.rec.ref} skipped: edited by an admin`, { fitmentId: p.id, ref: p.rec.ref });
      } else {
        report.unchanged++;
      }
    } catch (e) {
      report.failed.push({ ref: p.rec.ref, error: errMsg(e) });
    }
  }
  for (const f of report.failed) log("ERROR", "FITMENT_FAILED", `${f.ref ?? "?"}: ${f.error}`, f);
  for (const w of report.warnings) log("WARN", "FITMENT_LINK", w);
  log(
    "INFO",
    "POWERTRONIC_IMPORT",
    `Dataset import: ${report.created} created, ${report.updated} updated, ${report.unchanged} unchanged, ${report.skippedEdited} skipped (edited), ${report.failed.length} failed`,
    { ...report, failed: report.failed.length },
  );
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, {
    succeeded: report.created + report.updated + report.unchanged + report.skippedEdited,
    failed: report.failed.length,
    total: report.total,
  });
  return report;
}

// ───────────────────────────────────────────── official verification (opt-in)

const UNSUPPORTED_NOTE = /\b(unsupported|not supported|not currently supported|no longer (?:supported|offered|available|sold|listed)|discontinued)\b/i;

/**
 * Applies a reviewed official-website check (data/powertronic-official-verification.json). Run only after the
 * data has been reviewed. Never invents URLs; only https URLs on racedynamics.com / powertronicecu.com verify.
 */
export async function applyOfficialVerification(
  db: PrismaClient,
  file: OfficialVerificationFile,
  opts: { dryRun?: boolean; userId?: string | null } = {},
): Promise<VerificationReport> {
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const checkedAt = new Date(file.checkedAt);
  if (!file.checkedAt || Number.isNaN(checkedAt.getTime())) throw new Error(`Invalid checkedAt "${file.checkedAt}"`);
  if (!Array.isArray(file.matches)) throw new Error("Verification file has no matches[]");
  const day = isoDay(checkedAt);

  const product = await db.product.findFirst({ where: { OR: [{ sku: POWERTRONIC.productSku }, { slug: POWERTRONIC.productSlug }] }, select: { id: true } });
  if (!product) throw new Error("PowerTRONIC product not found — run the dataset import first");
  const mans = await db.motorcycleBrand.findMany({ select: { id: true, name: true, slug: true } });
  const rows = await db.performanceFitment.findMany({ where: { productId: product.id } });
  const byKey = byBike(rows);

  const report: VerificationReport = { batchId: null, dryRun: dry, total: file.matches.length, updated: 0, unchanged: 0, skippedEdited: 0, verified: 0, markedUnsupported: 0, failed: [], byResult: {}, autoUnpublished: [] };
  const work: { row: PerformanceFitment; data: Record<string, unknown>; changes: ChangeRow[]; label: string }[] = [];

  file.matches.forEach((m, i) => {
    const label = `${m.manufacturer} ${m.model} (${m.yearLabel})`;
    const fail = (error: string) => report.failed.push({ ref: label, line: i + 1, error });
    report.byResult[m.result] = (report.byResult[m.result] ?? 0) + 1;
    const man = matchManufacturer(mans, m.manufacturer);
    if (!man) return fail(`Unknown manufacturer "${m.manufacturer}"`);
    const row = byKey.get(bikeKey(man.id, m.model, m.variant, m.yearLabel));
    if (!row) return fail("No matching fitment record (manufacturer + model + year label)");
    if (row.onespotEditedAt) {
      report.skippedEdited++;
      return;
    }
    const url = m.url?.trim() || null;
    const officialUrl = isOfficialUrl(url) ? url : null;
    const next = { ...row };
    switch (m.result) {
      case "official_match": {
        if (!officialUrl) return fail("official_match needs an https URL on racedynamics.com or powertronicecu.com — not applied");
        next.status = "OFFICIALLY_VERIFIED";
        next.sourceType = "OFFICIAL_WEBSITE";
        next.sourceUrl = officialUrl;
        next.lastVerifiedAt = checkedAt;
        if (userId) next.verifiedById = userId;
        if (typeof m.officialPriceInr === "number") {
          if (m.officialPriceInr === row.referenceMrp) {
            if (!row.mrpConfirmedAt) next.mrpConfirmedAt = checkedAt;
          } else {
            next.adminNotes = appendNote(
              next.adminNotes,
              row.referenceMrp === null
                ? `Official price ${inr(m.officialPriceInr)}; no reference MRP on record (checked ${day})`
                : `Official price ${inr(m.officialPriceInr)} differs from reference MRP ${inr(row.referenceMrp)} (checked ${day})`,
            );
          }
        }
        break;
      }
      case "official_model_only":
        next.adminNotes = appendNote(
          next.adminNotes,
          officialUrl ? `Official site lists this model; year/generation not confirmed: ${officialUrl} (checked ${day})` : `Official site lists this model; year/generation not confirmed (checked ${day})`,
        );
        break;
      case "contradicted": {
        const note = m.note?.trim() || "no details";
        const where = officialUrl ? ` ${officialUrl}` : "";
        if (m.note && UNSUPPORTED_NOTE.test(m.note)) {
          next.status = "NOT_CURRENTLY_SUPPORTED";
          next.adminNotes = appendNote(next.adminNotes, `Official site indicates not supported: ${note}${where} (checked ${day})`);
        } else {
          next.adminNotes = appendNote(next.adminNotes, `Official site contradicts this entry: ${note}${where} (checked ${day})`);
        }
        break;
      }
      case "not_found":
        next.adminNotes = appendNote(next.adminNotes, `Not found on official site (checked ${day})`);
        break;
      default:
        return fail(`Unknown result "${String((m as { result: unknown }).result)}"`);
    }

    const data: Record<string, unknown> = {};
    const changes: ChangeRow[] = [];
    for (const field of ["status", "sourceType", "sourceUrl", "lastVerifiedAt", "mrpConfirmedAt", "adminNotes", "verifiedById"] as const) {
      const a = row[field];
      const b = next[field];
      const equal = a instanceof Date || b instanceof Date ? sameDate(a as Date | null, b as Date | null) : a === b;
      if (equal) continue;
      data[field] = b;
      changes.push({ field, oldValue: str(a), newValue: str(b) });
    }
    if (!changes.length) {
      report.unchanged++;
      return;
    }
    if (next.status === "OFFICIALLY_VERIFIED" && row.status !== "OFFICIALLY_VERIFIED") report.verified++;
    if (next.status === "NOT_CURRENTLY_SUPPORTED" && row.status !== "NOT_CURRENTLY_SUPPORTED") report.markedUnsupported++;
    Object.assign(row, next); // later matches for the same row build on this one
    work.push({ row, data, changes, label });
  });

  if (dry) {
    report.updated = work.length;
    return report;
  }

  const batch = await startBatch(db, "POWERTRONIC_IMPORT", { userId, total: file.matches.length, notes: `PowerTRONIC official verification (checked ${day})` });
  report.batchId = batch.id;
  const logs: LogInput[] = [];
  // merge multiple matches for the same row into one update
  const merged = new Map<string, { updatedAt: Date; data: Record<string, unknown>; changes: ChangeRow[]; label: string }>();
  for (const w of work) {
    const cur = merged.get(w.row.id) ?? { updatedAt: w.row.updatedAt, data: {}, changes: [], label: w.label };
    Object.assign(cur.data, w.data);
    cur.changes.push(...w.changes);
    merged.set(w.row.id, cur);
  }
  for (const [id, w] of merged) {
    try {
      await db.$transaction(async (tx) => {
        await updateIfUnchanged(tx, { id, updatedAt: w.updatedAt, onespotEditedAt: null }, w.data);
        await tx.performanceFitmentChange.createMany({ data: w.changes.map((c) => ({ ...c, fitmentId: id, note: OFFICIAL_NOTE, batchId: batch.id, userId })) });
        report.autoUnpublished.push(...(await enforcePublishRules(tx, [id], { userId, note: "official verification", batchId: batch.id })));
      });
      report.updated++;
      logs.push({ action: "FITMENT_VERIFY", message: `${w.label}: ${w.changes.map((c) => `${c.field}=${c.newValue ?? "∅"}`).join("; ")}`.slice(0, 1000), data: { fitmentId: id }, productId: product.id, userId, batchId: batch.id });
    } catch (e) {
      report.failed.push({ ref: w.label, error: errMsg(e) });
    }
  }
  for (const f of report.failed) logs.push({ level: "ERROR", action: "FITMENT_VERIFY", message: `${f.ref}: ${f.error}`, productId: product.id, userId, batchId: batch.id });
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, { succeeded: report.updated + report.unchanged + report.skippedEdited, failed: report.failed.length, total: report.total });
  return report;
}

// ───────────────────────────────────────────── admin CSV import

function parseYesNo(v: string, col: string): boolean | undefined {
  const s = v.trim().toLowerCase();
  if (!s) return undefined;
  if (["yes", "y", "true", "1"].includes(s)) return true;
  if (["no", "n", "false", "0"].includes(s)) return false;
  throw new Error(`${col}: expected yes or no (got "${v}")`);
}

function parseInr(v: string, col: string): number | null {
  const s = v.replace(/[₹,\s]/g, "").replace(/^inr/i, "");
  if (!s) return null;
  if (!/^\d+$/.test(s)) throw new Error(`${col}: must be a whole non-negative rupee amount (got "${v}")`);
  const n = Number(s);
  if (!Number.isSafeInteger(n)) throw new Error(`${col}: amount too large`);
  return n;
}

function parseIsoDate(v: string, col: string): Date | null {
  if (!v.trim()) return null;
  const d = new Date(v.trim());
  if (Number.isNaN(d.getTime())) throw new Error(`${col}: not a valid ISO date (got "${v}")`);
  return d;
}

function parseHttpUrl(v: string, col: string): string | null {
  const s = v.trim();
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new Error(`${col}: not a valid URL (got "${v}")`);
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(`${col}: must be an http(s) URL`);
  return s;
}

function parseEnum<T extends string>(v: string, allowed: readonly T[], col: string): T | undefined {
  const s = v.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (!s) return undefined;
  if (!(allowed as readonly string[]).includes(s)) throw new Error(`${col}: must be one of ${allowed.join(", ")} (got "${v}")`);
  return s as T;
}

type FitmentDraft = {
  ref: string | null;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  yearFrom: number | null;
  yearTo: number | null;
  years: number[];
  referenceMrp: number | null;
  mrpConfirmedAt: Date | null;
  pdfFile: string | null;
  pdfPage: number | null;
  mrpVerification: MrpVerificationValue;
  officialMrp: number | null;
  generationStatus: EcuGenerationStatusValue;
  generationSourceUrls: string[];
  officialProductUrl: string | null;
  discrepancyNotes: string | null;
  status: FitmentStatusValue;
  sourceType: FitmentSourceTypeValue;
  sourceRef: string | null;
  sourceUrl: string | null;
  lastVerifiedAt: Date | null;
  isActive: boolean;
  adminNotes: string | null;
  manufacturerId: string;
  motorcycleId: string | null;
  verifiedById: string | null;
  dedupeKey: string;
};

const DRAFT_FIELDS = [
  "ref",
  "modelName",
  "variant",
  "yearLabel",
  "yearFrom",
  "yearTo",
  "years",
  "referenceMrp",
  "mrpConfirmedAt",
  "pdfFile",
  "pdfPage",
  "mrpVerification",
  "officialMrp",
  "generationStatus",
  "generationSourceUrls",
  "officialProductUrl",
  "discrepancyNotes",
  "status",
  "sourceType",
  "sourceRef",
  "sourceUrl",
  "lastVerifiedAt",
  "isActive",
  "adminNotes",
  "manufacturerId",
  "motorcycleId",
  "verifiedById",
  "dedupeKey",
] as const satisfies readonly (keyof FitmentDraft)[];

const sameValue = (a: unknown, b: unknown): boolean => {
  if (a instanceof Date || b instanceof Date) return sameDate((a as Date | null) ?? null, (b as Date | null) ?? null);
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  return a === b;
};

type ListingPriceChange = {
  listingId: string;
  sku: string;
  before: { price: number; priceApproved: boolean };
  after: { price: number; priceApproved: boolean };
};

/**
 * Admin CSV import (columns: FITMENT_CSV_COLUMNS). Rows with `id` update that record — a manual admin change, so
 * onespotEditedAt is set and every changed field is written to history. Rows without `id` create new records
 * (source type MANUAL unless given). Columns missing from the file are left unchanged; an empty cell clears the
 * value (booleans: empty = unchanged). Each row is validated completely before anything is written.
 *
 * onespot_price_inr / price_approved are written to the fitment's LISTING product (Product.price / priceApproved,
 * with PriceChangeLog rows) — never to the fitment. A price-only change does not mark the fitment as edited.
 * listing_sku, listing_status and pdf_*_text are export-only and ignored here.
 *
 * updated_at (the record's state at export time) guards against an old file: a row that would change a record edited
 * since then is refused, unless `overwriteNewer` is set. A row without it is imported, with a warning.
 * New records without a ref get the next PT-9xxx one. A published listing that no longer passes the publish gate is
 * taken off sale.
 */
export async function importFitmentCsv(db: PrismaClient, csvText: string, userId: string | null, opts: { dryRun?: boolean; overwriteNewer?: boolean } = {}): Promise<ImportReport> {
  const dry = !!opts.dryRun;
  const { columns, unknownColumns, rows } = parseFitmentCsv(csvText);
  const readOnly = columns.filter((c) => (FITMENT_CSV_READ_ONLY_COLUMNS as readonly string[]).includes(c));
  const report: ImportReport = {
    batchId: null,
    dryRun: dry,
    total: rows.length,
    created: 0,
    updated: 0,
    unchanged: 0,
    skippedEdited: 0,
    failed: [],
    duplicateCandidatePairs: 0,
    linkedToMotorcycles: 0,
    manufacturers: { created: [], reused: [] },
    warnings: [
      ...(unknownColumns.length ? [`Ignored unknown columns: ${unknownColumns.join(", ")}`] : []),
      ...(readOnly.length ? [`Export-only columns ignored: ${readOnly.join(", ")}`] : []),
    ],
    autoUnpublished: [],
  };
  if (!columns.length) throw new Error("The CSV file is empty or has no recognised header row");
  const has = (c: FitmentCsvColumn) => columns.includes(c);

  const catalog = await ensurePowertronicCatalog(db, { dryRun: dry });
  const productId = catalog.productId;
  if (!productId && !dry) throw new Error("PowerTRONIC product could not be created");

  const mans = await db.motorcycleBrand.findMany({ select: { id: true, name: true, slug: true } });
  const manById = new Map(mans.map((m) => [m.id, m]));
  const motos = await db.motorcycle.findMany({ select: { id: true, slug: true, brandId: true } });
  const motoBySlug = new Map(motos.map((m) => [m.slug, m]));
  const motoSlugById = new Map(motos.map((m) => [m.id, m.slug]));
  const existing: PerformanceFitment[] = productId ? await db.performanceFitment.findMany({ where: { productId } }) : [];
  const byId = new Map(existing.map((f) => [f.id, f]));
  const keyOwner = new Map([...byBike(existing)].map(([k, f]) => [k, f.id as string]));
  const refOwner = new Map(existing.filter((f) => f.ref).map((f) => [f.ref as string, f.id as string]));
  let unguarded = 0;
  const listingIds = existing.map((f) => f.listingProductId).filter((x): x is string => !!x);
  const listings = listingIds.length
    ? await db.product.findMany({ where: { id: { in: listingIds } }, select: { id: true, sku: true, status: true, price: true, priceApproved: true, updatedAt: true } })
    : [];
  const listingById = new Map(listings.map((l) => [l.id, l]));
  const wantsPrice = has("onespot_price_inr") || has("price_approved");

  type Op = {
    line: number;
    kind: "create" | "update";
    id?: string;
    draft: FitmentDraft;
    changes: ChangeRow[];
    /** false = only the listing price changed; the fitment row itself is not written */
    fitmentChanged: boolean;
    price?: ListingPriceChange;
    /** updatedAt when read; the write is refused if it moved */
    readAt?: Date;
  };
  const ops: Op[] = [];
  const now = new Date();

  for (const { line, values } of rows) {
    try {
      const v = (c: FitmentCsvColumn) => (values[c] ?? "").trim();
      const text = (c: FitmentCsvColumn) => v(c) || null;
      const id = has("id") ? v("id") : "";
      const prev = id ? byId.get(id) : undefined;
      if (id && !prev) throw new Error(`id "${id}" is not a PowerTRONIC fitment record`);
      if (!prev && (!has("manufacturer") || !has("model") || !has("year_label"))) throw new Error("New records need manufacturer, model and year_label columns");

      const base: FitmentDraft = prev
        ? {
            ...(Object.fromEntries(DRAFT_FIELDS.map((f) => [f, prev[f]])) as FitmentDraft),
            status: prev.status as FitmentStatusValue,
            sourceType: prev.sourceType as FitmentSourceTypeValue,
          }
        : {
            ref: null,
            modelName: "",
            variant: null,
            yearLabel: "",
            yearFrom: null,
            yearTo: null,
            years: [],
            referenceMrp: null,
            mrpConfirmedAt: null,
            pdfFile: null,
            pdfPage: null,
            mrpVerification: "PDF_ONLY",
            officialMrp: null,
            generationStatus: "NEEDS_MANUFACTURER_CONFIRMATION",
            generationSourceUrls: [],
            officialProductUrl: null,
            discrepancyNotes: null,
            status: "NEEDS_VERIFICATION",
            sourceType: "MANUAL",
            sourceRef: null,
            sourceUrl: null,
            lastVerifiedAt: null,
            isActive: true,
            adminNotes: null,
            manufacturerId: "",
            motorcycleId: null,
            verifiedById: null,
            dedupeKey: "",
          };
      const d: FitmentDraft = { ...base, years: [...base.years], generationSourceUrls: [...base.generationSourceUrls] };

      if (has("ref")) d.ref = text("ref");
      if (has("manufacturer")) {
        if (!v("manufacturer")) throw new Error("manufacturer is required");
        const man = matchManufacturer(mans, v("manufacturer"));
        if (!man) throw new Error(`manufacturer "${v("manufacturer")}" does not exist (use an existing manufacturer name or slug)`);
        d.manufacturerId = man.id;
      }
      if (has("model")) {
        if (!v("model")) throw new Error("model is required");
        d.modelName = v("model");
      }
      if (has("variant")) d.variant = text("variant");
      if (has("year_label")) {
        if (!v("year_label")) throw new Error('year_label is required (use "Not specified" when unknown)');
        const py = parseYearLabel(v("year_label"));
        d.yearLabel = py.label;
        d.yearFrom = py.yearFrom;
        d.yearTo = py.yearTo;
        d.years = py.years;
      }
      if (has("reference_mrp_inr")) d.referenceMrp = parseInr(v("reference_mrp_inr"), "reference_mrp_inr");
      if (has("mrp_confirmed")) {
        const b = parseYesNo(v("mrp_confirmed"), "mrp_confirmed");
        if (b === true && !d.mrpConfirmedAt) d.mrpConfirmedAt = now;
        if (b === false) d.mrpConfirmedAt = null;
      }
      if (has("pdf_file")) d.pdfFile = text("pdf_file");
      if (has("pdf_page")) {
        const p = parseInr(v("pdf_page"), "pdf_page");
        if (p !== null && (p < 1 || p > 500)) throw new Error(`pdf_page: must be between 1 and 500 (got "${v("pdf_page")}")`);
        d.pdfPage = p;
      }
      if (has("mrp_verification")) {
        const s = parseEnum(v("mrp_verification"), MRP_VERIFICATIONS, "mrp_verification");
        if (s) d.mrpVerification = s;
      }
      if (has("official_mrp_inr")) d.officialMrp = parseInr(v("official_mrp_inr"), "official_mrp_inr");
      if (has("generation_status")) {
        const s = parseEnum(v("generation_status"), ECU_GENERATION_STATUSES, "generation_status");
        if (s) d.generationStatus = s;
      }
      if (has("generation_source_urls")) d.generationSourceUrls = splitCsvList(v("generation_source_urls")).map((u) => parseHttpUrl(u, "generation_source_urls") as string);
      if (has("official_product_url")) {
        d.officialProductUrl = parseHttpUrl(v("official_product_url"), "official_product_url");
        if (d.officialProductUrl && !isOfficialUrl(d.officialProductUrl)) throw new Error("official_product_url must be an https URL on racedynamics.com or powertronicecu.com");
      }
      if (has("discrepancy_notes")) d.discrepancyNotes = text("discrepancy_notes");
      if (has("status")) {
        const s = parseEnum(v("status"), FITMENT_STATUSES, "status");
        if (s) d.status = s;
      }
      if (has("source_type")) {
        const s = parseEnum(v("source_type"), FITMENT_SOURCE_TYPES, "source_type");
        if (s) d.sourceType = s;
      }
      if (has("source_ref")) d.sourceRef = text("source_ref");
      if (has("source_url")) d.sourceUrl = parseHttpUrl(v("source_url"), "source_url");
      if (has("last_verified_at")) d.lastVerifiedAt = parseIsoDate(v("last_verified_at"), "last_verified_at");
      if (has("active")) {
        const b = parseYesNo(v("active"), "active");
        if (b !== undefined) d.isActive = b;
      }
      if (has("admin_notes")) d.adminNotes = text("admin_notes");
      if (has("motorcycle_slug")) {
        const slug = v("motorcycle_slug");
        if (!slug) d.motorcycleId = null;
        else {
          const moto = motoBySlug.get(slug);
          if (!moto) throw new Error(`motorcycle_slug "${slug}" does not exist`);
          d.motorcycleId = moto.id;
        }
      }

      // cross-field rules
      if (d.motorcycleId) {
        const moto = motos.find((m) => m.id === d.motorcycleId);
        if (moto && moto.brandId !== d.manufacturerId) throw new Error(`motorcycle "${motoSlugById.get(d.motorcycleId)}" belongs to a different manufacturer`);
      }
      if (d.status === "OFFICIALLY_VERIFIED") {
        // same proof rule as the admin form and bulk action (src/validations/powertronic.ts)
        if (d.sourceType === "OFFICIAL_WEBSITE") {
          if (!isOfficialUrl(d.sourceUrl)) throw new Error("OFFICIALLY_VERIFIED needs an https source_url on racedynamics.com or powertronicecu.com");
        } else if (d.sourceType === "MANUFACTURER_CONFIRMATION") {
          if (!d.sourceRef && !d.adminNotes) throw new Error("OFFICIALLY_VERIFIED by manufacturer confirmation needs a source_ref describing it");
        } else {
          throw new Error("OFFICIALLY_VERIFIED needs source_type OFFICIAL_WEBSITE (with an official source_url) or MANUFACTURER_CONFIRMATION");
        }
        if (!prev || prev.status !== "OFFICIALLY_VERIFIED") {
          d.verifiedById = userId;
          if (!d.lastVerifiedAt) d.lastVerifiedAt = now;
        }
      }
      if (d.mrpConfirmedAt && d.referenceMrp === null) throw new Error("mrp_confirmed = yes requires a reference_mrp_inr");
      if ((PROVEN_GENERATION_STATUSES as readonly string[]).includes(d.generationStatus) && !d.generationSourceUrls.some(isGenerationProofUrl)) {
        throw new Error(`generation_status ${d.generationStatus} needs at least one https generation_source_urls entry on racedynamics.com or powertronicecu.com that is a specific page and not only a calibration map`);
      }
      if (d.mrpVerification === "DIFFERS_FROM_OFFICIAL" && d.officialMrp === null) throw new Error("mrp_verification DIFFERS_FROM_OFFICIAL requires official_mrp_inr");
      // bikes known only from the official store have no PDF MRP to compare with
      if (d.mrpVerification === "PDF_ONLY" && d.officialMrp !== null && d.referenceMrp !== null) throw new Error("official_mrp_inr must be empty when mrp_verification is PDF_ONLY");

      // Onespot selling price lives on the listing product
      let price: ListingPriceChange | undefined;
      if (wantsPrice) {
        const priceCell = has("onespot_price_inr") ? v("onespot_price_inr") : "";
        const approvedCell = has("price_approved") ? v("price_approved") : "";
        const listing = prev?.listingProductId ? listingById.get(prev.listingProductId) : undefined;
        if (!listing) {
          const approved = approvedCell ? parseYesNo(approvedCell, "price_approved") : undefined;
          const p = priceCell ? parseInr(priceCell, "onespot_price_inr") : null;
          if ((p !== null && p > 0) || approved === true) {
            throw new Error("This fitment has no listing product yet — run the listing sync first, then set onespot_price_inr / price_approved");
          }
        } else {
          const before = { price: listing.price, priceApproved: listing.priceApproved };
          const after = { ...before };
          if (has("onespot_price_inr")) after.price = parseInr(priceCell, "onespot_price_inr") ?? 0;
          if (has("price_approved")) {
            const b = parseYesNo(approvedCell, "price_approved");
            if (b !== undefined) after.priceApproved = b;
          }
          if (after.priceApproved && !(after.price > 0)) throw new Error("price_approved = yes requires an onespot_price_inr above 0");
          if (listing.status === "PUBLISHED" && !(after.priceApproved && after.price > 0)) {
            throw new Error(`Listing ${listing.sku} is published — unpublish it before removing its approved price`);
          }
          if (before.price !== after.price || before.priceApproved !== after.priceApproved) price = { listingId: listing.id, sku: listing.sku, before, after };
        }
      }

      const man = manById.get(d.manufacturerId);
      if (!man) throw new Error("manufacturer is required");
      d.dedupeKey = fitmentKey(man.slug, d.modelName, d.variant, d.yearLabel);
      const key = bikeKey(man.id, d.modelName, d.variant, d.yearLabel);
      const owner = keyOwner.get(key);
      if (owner && owner !== prev?.id) {
        const other = byId.get(owner);
        throw new Error(
          other
            ? `A record for ${man.name} ${d.modelName} (${d.yearLabel}) already exists (id ${owner}${other.ref ? `, ${other.ref}` : ""}) — put its id in the id column to update it`
            : `Another row in this file already uses ${man.name} ${d.modelName} (${d.yearLabel})`,
        );
      }

      const refTaken = d.ref ? refOwner.get(d.ref) : undefined;
      if (refTaken && refTaken !== prev?.id) throw new Error(`ref ${d.ref} is already used by another record`);

      if (!prev) {
        if (d.ref) refOwner.set(d.ref, `new:${line}`);
        ops.push({ line, kind: "create", draft: d, fitmentChanged: true, changes: [{ field: "created", oldValue: null, newValue: `${man.name} ${d.modelName} (${d.yearLabel})` }] });
        keyOwner.set(key, `new:${line}`);
        continue;
      }
      const changes: ChangeRow[] = [];
      for (const f of DRAFT_FIELDS) {
        if (f === "dedupeKey" || f === "yearFrom" || f === "yearTo" || f === "years") continue;
        const a = prev[f] as unknown;
        const b = d[f] as unknown;
        if (sameValue(a, b)) continue;
        const show = (x: unknown) =>
          f === "motorcycleId" ? (x ? (motoSlugById.get(x as string) ?? (x as string)) : null) : f === "manufacturerId" ? (x ? (manById.get(x as string)?.name ?? (x as string)) : null) : str(x);
        changes.push({ field: f, oldValue: show(a), newValue: show(b) });
      }
      const fitmentChanged = changes.length > 0;
      if (price) {
        const note = `on listing ${price.sku}`;
        if (price.before.price !== price.after.price) changes.push({ field: "onespotPrice", oldValue: String(price.before.price), newValue: String(price.after.price), note });
        if (price.before.priceApproved !== price.after.priceApproved)
          changes.push({ field: "priceApproved", oldValue: yesNoStr(price.before.priceApproved), newValue: yesNoStr(price.after.priceApproved), note });
      }
      if (!changes.length) {
        report.unchanged++;
        continue;
      }
      const exportedAt = has("updated_at") ? parseIsoDate(v("updated_at"), "updated_at") : null;
      if (!exportedAt) unguarded++;
      else if (!opts.overwriteNewer) {
        const listing = price ? listingById.get(price.listingId) : undefined;
        const newer = [prev.updatedAt, ...(listing ? [listing.updatedAt] : [])].find((d2) => d2 > exportedAt);
        if (newer) {
          throw new Error(
            `The record changed on ${newer.toISOString()}, after this file was exported (updated_at ${exportedAt.toISOString()}). It would overwrite: ${changes.map((c) => c.field).join(", ")}. Export again, or tick "Overwrite newer records"`,
          );
        }
      }
      const prevKey = bikeKey(prev.manufacturerId, prev.modelName, prev.variant, prev.yearLabel);
      if (prevKey !== key) {
        keyOwner.delete(prevKey);
        keyOwner.set(key, prev.id);
      }
      if (prev.ref !== d.ref) {
        if (prev.ref) refOwner.delete(prev.ref);
        if (d.ref) refOwner.set(d.ref, prev.id);
      }
      ops.push({ line, kind: "update", id: prev.id, draft: d, changes, fitmentChanged, price, readAt: prev.updatedAt });
    } catch (e) {
      report.failed.push({ line, ref: values.ref || values.id || undefined, error: errMsg(e) });
    }
  }

  if (unguarded) report.warnings.push(`${unguarded} changed row${unguarded === 1 ? " has" : "s have"} no updated_at, so it could not be checked whether the database is newer than this file`);
  for (const op of ops) if (op.draft.motorcycleId) report.linkedToMotorcycles++;

  if (dry) {
    for (const op of ops) report[op.kind === "create" ? "created" : "updated"]++;
    return report;
  }

  const batch = await startBatch(db, "POWERTRONIC_IMPORT", { userId, total: rows.length, notes: "PowerTRONIC admin CSV import" });
  report.batchId = batch.id;
  const logs: LogInput[] = [];
  for (const op of ops) {
    try {
      const id = await db.$transaction(async (tx) => {
        const generationTouched = op.changes.some((c) => c.field === "generationStatus" || c.field === "generationSourceUrls");
        const data = { ...op.draft, onespotEditedAt: now, ...(generationTouched ? { generationCheckedAt: now } : {}) };
        let fid: string;
        if (op.kind === "create") {
          const ref = data.ref ?? (await nextAdminRef(tx, productId as string)); // a record without a ref could never get a listing
          fid = (await tx.performanceFitment.create({ data: { ...data, ref, productId: productId as string }, select: { id: true } })).id;
        } else {
          fid = op.id as string;
          // price-only change: the fitment row is not touched
          if (op.fitmentChanged) await updateIfUnchanged(tx, { id: fid, updatedAt: op.readAt as Date }, data);
        }
        if (op.price) {
          await logPriceChanges(tx, { productId: op.price.listingId, before: op.price.before, after: op.price.after, userId, note: `PowerTRONIC admin CSV import (line ${op.line})` });
          const { count } = await tx.product.updateMany({ where: { id: op.price.listingId, price: op.price.before.price, priceApproved: op.price.before.priceApproved }, data: { price: op.price.after.price, priceApproved: op.price.after.priceApproved } });
          if (count !== 1) throw new Error(EDITED_DURING_RUN);
        }
        const base = `Admin CSV import (line ${op.line})`;
        await tx.performanceFitmentChange.createMany({
          data: op.changes.map((c) => ({ field: c.field, oldValue: c.oldValue, newValue: c.newValue, fitmentId: fid, note: c.note ? `${base} — ${c.note}` : base, batchId: batch.id, userId })),
        });
        if (op.kind === "update") report.autoUnpublished.push(...(await enforcePublishRules(tx, [fid], { userId, note: `CSV import, line ${op.line}`, batchId: batch.id })));
        return fid;
      });
      report[op.kind === "create" ? "created" : "updated"]++;
      logs.push({
        action: op.kind === "create" ? "FITMENT_CREATE" : "FITMENT_UPDATE",
        message: `Line ${op.line}: ${op.draft.modelName} (${op.draft.yearLabel}) ${op.kind === "create" ? "created" : `updated: ${op.changes.map((c) => c.field).join(", ")}`}`,
        data: { fitmentId: id, line: op.line },
        productId,
        userId,
        batchId: batch.id,
      });
    } catch (e) {
      report.failed.push({ line: op.line, ref: op.draft.ref ?? undefined, error: errMsg(e) });
    }
  }
  for (const f of report.failed) logs.push({ level: "ERROR", action: "FITMENT_FAILED", message: `Line ${f.line}: ${f.error}`, data: f, productId, userId, batchId: batch.id });
  logs.push({
    action: "POWERTRONIC_IMPORT",
    message: `Admin CSV import: ${report.created} created, ${report.updated} updated, ${report.unchanged} unchanged, ${report.autoUnpublished.length} unpublished, ${report.failed.length} failed`,
    data: { autoUnpublished: report.autoUnpublished },
    productId,
    userId,
    batchId: batch.id,
  });
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, { succeeded: report.created + report.updated + report.unchanged, failed: report.failed.length, total: report.total });
  return report;
}

/** Re-export for callers that build CSV rows next to the import (keeps one import site for the contract). */
export type { FitmentCsvRow };
