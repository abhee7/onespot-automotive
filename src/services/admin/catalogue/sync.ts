// Sync: extracted JSON -> staged SourceProduct rows. Idempotent. Never touches Onespot product fields.
import { readFile } from "node:fs/promises";
import { Prisma } from "../../../generated/prisma/client";
import type { CatalogueImportStatus } from "../../../generated/prisma/enums";
import { computeConflict } from "./conflict";
import { findDuplicateIn, loadDuplicateIndex, type DuplicateIndex } from "./duplicates";
import { finishBatch, startBatch, writeLog, writeLogs, type LogInput } from "./logs";
import { ecuRecordChanges } from "./ecu-map";
import { LINK_FLAGS, linkOfficialRecords, type LinkReport } from "./ecu-link";
import { evaluateRecord } from "./evaluate";
import { ensureSource } from "./source";
import { getSourceDef } from "./sources";
import { SOURCE_KEY, type Counts, type Db, type SourceFile, type SourceRecord } from "./types";
import type { PrismaClient } from "../../../generated/prisma/client";
import { errorText } from "../error-text";

export type SyncResult = {
  batchId: string;
  total: number;
  created: number;
  updated: number;
  conflicts: number;
  duplicates: number;
  invalid: number;
  byStatus: Counts;
  /** PowerTRONIC / FuelX only: how official records were matched to existing fitments and listings */
  links?: LinkReport;
};

const IMPORTED_STATES: CatalogueImportStatus[] = ["IMPORTED", "PUBLISHED"];
/** admin-set flags that must survive a re-sync */
const PRESERVED_FLAGS: readonly string[] = ["duplicate_resolved", ...LINK_FLAGS];
const CREATE_CHUNK = 50;

function assertRecord(r: unknown, i: number): asserts r is SourceRecord {
  const o = r as Partial<SourceRecord> | null;
  if (!o || typeof o !== "object" || o.sourceProductId === undefined || !o.handle || !o.sourceUrl || !Array.isArray(o.variants)) {
    throw new Error(`Invalid source record at index ${i}`);
  }
}

export async function loadSourceFile(input: string | SourceFile): Promise<SourceRecord[]> {
  const parsed: unknown = typeof input === "string" ? JSON.parse((await readFile(input, "utf8")).replace(/^﻿/, "")) : input;
  const products = (parsed as SourceFile | null)?.products;
  if (!Array.isArray(products)) throw new Error("Extract file has no `products` array.");
  products.forEach((p, i) => assertRecord(p, i));
  // the Race Dynamics extract stores each distinct description once and refers to it by hash
  const shared = (parsed as { descriptions?: Record<string, string> }).descriptions;
  if (!shared) return products as SourceRecord[];
  return (products as SourceRecord[]).map((p) => {
    const ref = p.descriptionRef;
    if (typeof ref !== "string") return p;
    if (!(ref in shared)) throw new Error(`Description ${ref} of product ${p.sourceProductId} is missing from the extract file.`);
    return { ...p, sourceDescriptionHtml: shared[ref] };
  });
}

export async function countByStatus(db: Db, sourceId?: string): Promise<Counts> {
  const rows = await db.sourceProduct.groupBy({ by: ["status"], where: sourceId ? { sourceId } : undefined, _count: { _all: true } });
  const out: Counts = {};
  for (const r of rows) out[r.status] = r._count._all;
  return out;
}

export async function syncFromExtract(db: PrismaClient, input: string | SourceFile, userId?: string | null, sourceKey: string = SOURCE_KEY): Promise<SyncResult> {
  const def = getSourceDef(sourceKey);
  const records = await loadSourceFile(input);
  const wrongHost = records.find((r) => new URL(r.sourceUrl).origin !== new URL(def.baseUrl).origin);
  if (wrongHost) throw new Error(`The file does not belong to ${def.name}: it contains ${wrongHost.sourceUrl}`);
  const source = await ensureSource(db, userId, def.key);
  const batch = await startBatch(db, "SYNC", { sourceId: source.id, userId, total: records.length });
  const logs: LogInput[] = [];
  const result: SyncResult = { batchId: batch.id, total: records.length, created: 0, updated: 0, conflicts: 0, duplicates: 0, invalid: 0, byStatus: {} };

  try {
    const existingRows = await db.sourceProduct.findMany({ where: { sourceId: source.id } });
    const existing = new Map(existingRows.map((r) => [r.sourceProductId, r]));
    const dupIndex: DuplicateIndex = await loadDuplicateIndex(db);

    const creates: Prisma.SourceProductCreateManyInput[] = [];

    for (const rec of records) {
      const pid = String(rec.sourceProductId);
      const row = existing.get(pid);
      const ev = evaluateRecord(rec, source, row?.reviewFlags);
      const common = {
        handle: rec.handle,
        sourceUrl: rec.sourceUrl,
        title: rec.title,
        vendor: rec.vendor ?? null,
        productType: rec.productType ?? null,
        data: rec as unknown as Prisma.InputJsonValue,
        variantCount: rec.variants.length,
        imageCount: rec.images?.length ?? 0,
        sourcePriceMin: ev.priceMin,
        sourcePriceMax: ev.priceMax,
        extractedAt: new Date(rec.extractedAt),
      };

      // ── already imported: record a conflict, never change status or Onespot fields ──
      if (row && row.productId && IMPORTED_STATES.includes(row.status)) {
        const product = await db.product.findUnique({
          where: { id: row.productId },
          select: {
            sourceDescriptionHtml: true,
            sourcePrice: true,
            sourceCompareAtPrice: true,
            images: { select: { sourceUrl: true, sortOrder: true } },
            variants: { select: { sourceVariantId: true, title: true, sourcePrice: true, sourceCompareAtPrice: true } },
          },
        });
        // ECU listings carry Onespot's own copy and may have no source fields, so compare with the previous extraction;
        // an earlier unreviewed change stays visible
        const changes = def.kind === "ECU" ? ecuRecordChanges(row.data as unknown as SourceRecord, rec) : product ? computeConflict(rec, row.title, product) : null;
        const conflict = changes ?? (def.kind === "ECU" ? row.conflict : null);
        await db.sourceProduct.update({
          where: { id: row.id },
          data: { ...common, conflict: conflict ? (conflict as unknown as Prisma.InputJsonValue) : Prisma.DbNull },
        });
        result.updated++;
        if (changes) {
          result.conflicts++;
          logs.push({
            level: "WARN",
            action: "CONFLICT",
            message: `Source changed after import: ${Object.keys(changes).join(", ")}`,
            data: changes,
            productId: row.productId,
            sourceProductId: row.id,
            userId,
            batchId: batch.id,
          });
        }
        continue;
      }

      // ── staged (not yet imported) ──
      const preserved = (row?.reviewFlags ?? []).filter((f) => PRESERVED_FLAGS.includes(f));
      const flags = new Set<string>([...ev.flags, ...preserved]);
      let status: CatalogueImportStatus = ev.status;
      let duplicateOfId: string | null = null;

      if (row?.status === "ARCHIVED") {
        status = "ARCHIVED"; // an admin skipped it; keep that decision
      } else if (def.kind === "RETAIL" && !preserved.includes("duplicate_resolved")) {
        const dup = findDuplicateIn(dupIndex, {
          sourceUrl: rec.sourceUrl,
          sourceProductId: pid,
          sourceName: source.name,
          title: rec.title,
          variantSourceIds: rec.variants.map((v) => String(v.sourceVariantId)),
          skus: rec.variants.map((v) => v.sku ?? "").filter(Boolean),
          ownProductId: row?.productId ?? null,
        });
        if (dup) {
          status = "NEEDS_REVIEW";
          duplicateOfId = dup.productId;
          flags.add("possible_duplicate");
          result.duplicates++;
          logs.push({ level: "WARN", action: "MATCH", message: `Possible duplicate of an existing product (matched by ${dup.reason}).`, data: dup, sourceProductId: row?.id ?? null, userId, batchId: batch.id });
        }
      }
      if (!ev.valid && status !== "ARCHIVED") result.invalid++;

      const data = { ...common, status, reviewFlags: [...flags], duplicateOfId, conflict: Prisma.DbNull, error: null };
      if (row) {
        await db.sourceProduct.update({ where: { id: row.id }, data });
        result.updated++;
      } else {
        creates.push({ ...data, sourceProductId: pid, sourceId: source.id });
        result.created++;
      }
    }
    for (let i = 0; i < creates.length; i += CREATE_CHUNK) await db.sourceProduct.createMany({ data: creates.slice(i, i + CREATE_CHUNK) });
    if (def.kind === "ECU") {
      result.links = await linkOfficialRecords(db, source.id, { userId, batchId: batch.id });
      result.duplicates = result.links.possibleDuplicates;
    }

    result.byStatus = await countByStatus(db, source.id);
    logs.unshift({
      action: "SYNC",
      message: `Synced ${records.length} source products (${result.created} new, ${result.updated} updated, ${result.conflicts} conflicts, ${result.duplicates} possible duplicates).`,
      data: { ...result },
      userId,
      batchId: batch.id,
    });
    await writeLogs(db, logs);
    await finishBatch(db, batch.id, { succeeded: records.length, failed: 0, processed: records.length });
    return result;
  } catch (e) {
    const message = errorText(e);
    await writeLog(db, { level: "ERROR", action: "SYNC", message: `Sync failed: ${message}`, userId, batchId: batch.id });
    await finishBatch(db, batch.id, { succeeded: 0, failed: records.length, notes: message.slice(0, 500) });
    throw e;
  }
}

/** Re-evaluates the staging status of every NOT-yet-imported row from its stored data (used after authorisation changes). */
export async function reevaluateStaged(db: Db, sourceId: string): Promise<number> {
  const source = await db.catalogueSource.findUniqueOrThrow({ where: { id: sourceId } });
  const rows = await db.sourceProduct.findMany({
    where: { sourceId, status: { in: ["DISCOVERED", "EXTRACTED", "NEEDS_REVIEW", "IMAGE_PERMISSION_PENDING", "READY_TO_IMPORT", "FAILED"] } },
  });
  let changed = 0;
  for (const row of rows) {
    if (row.duplicateOfId && !row.reviewFlags.includes("duplicate_resolved")) continue; // keep duplicate review
    const ev = evaluateRecord(row.data as unknown as SourceRecord, source, row.reviewFlags);
    if (ev.status !== row.status) {
      await db.sourceProduct.update({ where: { id: row.id }, data: { status: ev.status } });
      changed++;
    }
  }
  return changed;
}
