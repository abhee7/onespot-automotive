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
// The text builders are in powertronic-builders.ts and the publish gate in powertronic-gate.ts (both free of "server-only").
//
// Used by the admin (Next server code) and the CLI (scripts/powertronic/import.ts, run with --conditions=react-server).
import "server-only";
import type { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { POWERTRONIC } from "../../lib/powertronic/constants";
import {
  formatZodIssues,
  isGenerationProofUrl,
  keepEvidenceNotes,
  powertronicMatchingFileSchema,
  powertronicPdfProductsFileSchema,
  type PowertronicMatchingFile,
  type PowertronicPdfProductsFile,
} from "../../validations/powertronic-matching";
import { finishBatch, startBatch, writeLogs, type LogInput } from "./catalogue/logs";
import { ensureEcuCategory } from "./ecu-category";
import {
  arrEqual,
  buildListingDescriptions,
  buildListingName,
  buildListingSku,
  buildListingSlug,
  buildListingSpecs,
  buildListingTags,
  generationPatch,
  LISTING_SLUG_PREFIX,
  LISTING_SOURCE_NAMES,
  listingInput,
  listingSourceName,
  listingSourcePrice,
  specsEqual,
} from "./powertronic-builders";
import { enforcePublishRules, familyProductId, type AutoUnpublished } from "./powertronic-gate";

// Callers may keep importing the builders and the publish gate from here.
export * from "./powertronic-builders";
export {
  checkListingPublishable,
  findDuplicateCandidateFitmentIds,
  PUBLISHABLE_FITMENT_STATUSES,
  PUBLISHABLE_GENERATION_STATUSES,
  type PublishabilityFitment,
  type PublishabilityListing,
} from "./powertronic-gate";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const str = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.join(" | ") : String(v));
const EDITED_DURING_RUN = "was changed in the admin while this was running — not touched, run it again";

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
  compatibility: { select: { id: true, motorcycleId: true, source: true, yearFrom: true, yearTo: true, years: true, notes: true, evidence: true, sourceUrl: true } },
} satisfies Prisma.ProductSelect;
type ListingRow = Prisma.ProductGetPayload<{ select: typeof LISTING_SELECT }>;

type CompatPlan = {
  create: Prisma.CompatibilityUncheckedCreateInput | null;
  update: { id: string; data: Prisma.CompatibilityUncheckedUpdateInput } | null;
  removeIds: string[];
};

function planCompatibility(
  f: { ref: string | null; yearLabel: string; yearFrom: number | null; yearTo: number | null; years: number[]; motorcycleId: string | null; sourceRef: string | null; sourceUrl: string | null },
  listingId: string | null,
  existing: ListingRow["compatibility"],
): CompatPlan {
  const plan: CompatPlan = { create: null, update: null, removeIds: [] };
  for (const c of existing) if (c.source === "IMPORTED" && c.motorcycleId !== f.motorcycleId) plan.removeIds.push(c.id);
  if (!f.motorcycleId) return plan;
  const want = {
    yearFrom: f.yearFrom,
    yearTo: f.yearTo,
    years: f.years, // the exact years: "2016–2021 & 2023" must not cover 2022
    notes: `Race Dynamics PowerTRONIC fitment ${f.ref ?? "(no ref)"} (${f.yearLabel})`,
    evidence: f.sourceRef,
    sourceUrl: f.sourceUrl,
  };
  const row = existing.find((c) => c.motorcycleId === f.motorcycleId);
  if (!row) plan.create = { ...want, verified: false, source: "IMPORTED", motorcycleId: f.motorcycleId, productId: listingId ?? "" };
  else if (row.source === "IMPORTED" && (row.yearFrom !== want.yearFrom || row.yearTo !== want.yearTo || row.years.join() !== want.years.join() || row.notes !== want.notes || row.evidence !== want.evidence || row.sourceUrl !== want.sourceUrl)) {
    plan.update = { id: row.id, data: want };
  }
  return plan;
}

const compatChanges = (p: CompatPlan) => (p.create ? 1 : 0) + (p.update ? 1 : 0) + p.removeIds.length;

/**
 * Idempotently creates / refreshes ONE listing Product per PowerTRONIC fitment and links it (listingProductId).
 * - New listing: DRAFT, price 0, unapproved, not a sample; category ECU & Fuel Management, brand Race Dynamics.
 * - Existing listing whose CONTENT an admin edited (onespotEditedAt; a price or publish change does not count): skipped,
 *   except that a title that is still one of our generated ones follows the verified generation (name, generation
 *   spec row and tag). A title the admin wrote is never changed.
 * - Existing un-edited listing: only name, specs, tags and sourcePrice are refreshed; price / priceApproved / status,
 *   slug, SKU and descriptions are never changed.
 * - Fitments that come from the official store (no PDF MRP) get sourcePrice = officialMrp and copy that names the store.
 * - A Compatibility row (source IMPORTED, unverified) mirrors the fitment's Shop-by-Bike motorcycle.
 * - Only products linked to (or created for) a fitment are touched; an SKU already used by an unrelated product is an error.
 */
export async function syncPowertronicListings(db: PrismaClient, opts: { dryRun?: boolean; userId?: string | null } = {}): Promise<ListingSyncReport> {
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const productId = await familyProductId(db);
  const [category, brand] = await Promise.all([
    ensureEcuCategory(db, { dryRun: dry }),
    db.brand.findFirst({ where: { OR: [{ slug: POWERTRONIC.brandSlug }, { name: { equals: POWERTRONIC.brandName, mode: "insensitive" } }] }, select: { id: true } }),
  ]);
  if (!category && !dry) throw new Error(`Category "${POWERTRONIC.categoryName}" could not be prepared`);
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
    | { kind: "update"; ref: string | null; fitmentId: string; listing: ListingRow; link: boolean; data: Prisma.ProductUncheckedUpdateManyInput; fields: string[]; oldName: string; compat: CompatPlan }
    | { kind: "skippedEdited"; ref: string | null; fitmentId: string; listing: ListingRow; link: boolean }
    | { kind: "unchanged"; ref: string | null };
  const plans: Plan[] = [];

  for (const f of fitments) {
    try {
      const input = listingInput(f);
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
          if (!LISTING_SOURCE_NAMES.includes(orphan.sourceName ?? "")) throw new Error(`SKU ${sku} is already used by another product (not a PowerTRONIC listing) — not touched`);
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
            categoryId: category?.id ?? "", // null only in a dry run
            brandId: brand.id,
            sourceName: listingSourceName(input),
            sourcePrice: listingSourcePrice(input),
            sourceCurrency: "INR",
            sourceExtractedAt: f.priceExtractedAt,
          },
          compat: planCompatibility(f, null, []),
        });
        continue;
      }

      const link = f.listingProductId !== listing.id;
      if (listing.onespotEditedAt) {
        const patch = generationPatch(listing, input);
        if (patch) plans.push({ kind: "update", ref: f.ref, fitmentId: f.id, listing, link, data: patch, fields: Object.keys(patch), oldName: listing.name, compat: { create: null, update: null, removeIds: [] } });
        else plans.push({ kind: "skippedEdited", ref: f.ref, fitmentId: f.id, listing, link });
        continue;
      }
      const data: Prisma.ProductUncheckedUpdateManyInput = {};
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
      if (listing.sourcePrice !== listingSourcePrice(input)) {
        data.sourcePrice = listingSourcePrice(input);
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
          if (p.fields.length) {
            const { count } = await tx.product.updateMany({ where: { id: p.listing.id, name: p.listing.name, onespotEditedAt: p.listing.onespotEditedAt }, data: p.data });
            if (count !== 1) throw new Error(`Listing ${p.listing.sku} ${EDITED_DURING_RUN}`);
          }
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

/** Writes a row only if no admin touched it since it was read. */
async function updateUntouched(tx: Prisma.TransactionClient, w: { id: string; updatedAt: Date; ref: string; data: Prisma.PerformanceFitmentUncheckedUpdateManyInput }) {
  const { count } = await tx.performanceFitment.updateMany({ where: { id: w.id, onespotEditedAt: null, updatedAt: w.updatedAt }, data: w.data });
  if (count !== 1) throw new Error(`${w.ref} ${EDITED_DURING_RUN}`);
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
  const work: { id: string; updatedAt: Date; ref: string; data: Prisma.PerformanceFitmentUncheckedUpdateManyInput; changes: FieldChange[]; diffs: PrintedTextDifference[] }[] = [];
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
    const upd: Prisma.PerformanceFitmentUncheckedUpdateManyInput = {};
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
    work.push({ id: f.id, updatedAt: f.updatedAt, ref, data: upd, changes, diffs: textChanged ? diffs : [] });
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
        await updateUntouched(tx, w);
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
  /** refs the file calls V3 / V4 verified although every link is a calibration map or the homepage: kept unconfirmed */
  heldBack: string[];
  /** published listings taken off sale because the new data no longer allows them */
  autoUnpublished: AutoUnpublished[];
  errors: { ref: string | null; error: string }[];
};

/**
 * Applies data/powertronic-2026-matching.json (parsed JSON, validated with powertronicMatchingFileSchema): sets
 * generationStatus, generationSourceUrls, generationNotes, officialProductUrl, mrpVerification, officialMrp,
 * discrepancyNotes, imageMatchStatus and generationCheckedAt. Absent optional keys leave a field unchanged.
 * A V3 / V4 "verified" row whose links are only calibration maps is stored as needing confirmation (heldBack).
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

  const report: MatchingReport = { batchId: null, dryRun: dry, total: data.rows.length, updated: 0, unchanged: 0, skippedEdited: 0, fieldChanges: 0, heldBack: [], autoUnpublished: [], errors: [] };
  const work: { id: string; updatedAt: Date; ref: string; data: Prisma.PerformanceFitmentUncheckedUpdateManyInput; changes: FieldChange[] }[] = [];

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

    // a calibration map shows that a tune file exists, not that a kit is sold for the bike
    const unproven = (row.generationStatus === "V3_VERIFIED" || row.generationStatus === "V4_VERIFIED") && !row.generationSourceUrls.some(isGenerationProofUrl);
    if (unproven) report.heldBack.push(row.ref);
    const next: Record<string, unknown> = {
      generationStatus: unproven ? "NEEDS_MANUFACTURER_CONFIRMATION" : row.generationStatus,
      generationSourceUrls: row.generationSourceUrls,
      mrpVerification,
      officialMrp,
    };
    if (row.generationNotes !== undefined) next.generationNotes = keepEvidenceNotes(row.generationNotes, f.generationNotes);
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
    work.push({ id: f.id, updatedAt: f.updatedAt, ref: row.ref, data: upd as Prisma.PerformanceFitmentUncheckedUpdateManyInput, changes });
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
        await updateUntouched(tx, w);
        await tx.performanceFitmentChange.createMany({ data: w.changes.map((c) => ({ ...c, fitmentId: w.id, note: NOTE, batchId: batch.id, userId })) });
        report.autoUnpublished.push(...(await enforcePublishRules(tx, [w.id], { userId, note: "official-site matching", batchId: batch.id })));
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
      message: `Official matching: ${report.updated} updated (${report.fieldChanges} field changes), ${report.unchanged} unchanged, ${report.skippedEdited} skipped (edited), ${report.heldBack.length} kept unconfirmed (maps only), ${report.autoUnpublished.length} unpublished, ${report.errors.length} errors`,
      data: report,
      productId,
      userId,
      batchId: batch.id,
    },
  ]);
  await finishBatch(db, batch.id, { succeeded: report.updated + report.unchanged + report.skippedEdited, failed: report.errors.length, total: report.total });
  return report;
}
