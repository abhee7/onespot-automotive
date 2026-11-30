// Sync: extracted JSON -> staged SourceProduct rows. Idempotent. Never touches Onespot product fields.
import { readFile } from "node:fs/promises";
import { Prisma } from "../../../generated/prisma/client";
import type { CatalogueImportStatus } from "../../../generated/prisma/enums";
import { computeConflict } from "./conflict";
import { findDuplicateIn, loadDuplicateIndex, type DuplicateIndex } from "./duplicates";
import { finishBatch, startBatch, writeLog, writeLogs, type LogInput } from "./logs";
import { evaluateStaged } from "./normalise";
import { ensureSource } from "./source";
import type { Counts, Db, SourceFile, SourceRecord } from "./types";

export type SyncResult = {
  batchId: string;
  total: number;
  created: number;
  updated: number;
  conflicts: number;
  duplicates: number;
  invalid: number;
  byStatus: Counts;
};

const IMPORTED_STATES: CatalogueImportStatus[] = ["IMPORTED", "PUBLISHED"];
/** admin-set flags that must survive a re-sync */
const PRESERVED_FLAGS = ["duplicate_resolved"];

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
  return products as SourceRecord[];
}

export async function countByStatus(db: Db, sourceId?: string): Promise<Counts> {
  const rows = await db.sourceProduct.groupBy({ by: ["status"], where: sourceId ? { sourceId } : undefined, _count: { _all: true } });
  const out: Counts = {};
  for (const r of rows) out[r.status] = r._count._all;
  return out;
}

export async function syncFromExtract(db: Db, input: string | SourceFile, userId?: string | null): Promise<SyncResult> {
  const records = await loadSourceFile(input);
  const source = await ensureSource(db, userId);
  const batch = await startBatch(db, "SYNC", { sourceId: source.id, userId, total: records.length });
  const logs: LogInput[] = [];
  const result: SyncResult = { batchId: batch.id, total: records.length, created: 0, updated: 0, conflicts: 0, duplicates: 0, invalid: 0, byStatus: {} };

  try {
    const existingRows = await db.sourceProduct.findMany({ where: { sourceId: source.id } });
    const existing = new Map(existingRows.map((r) => [r.sourceProductId, r]));
    const dupIndex: DuplicateIndex = await loadDuplicateIndex(db);

    for (const rec of records) {
      const pid = String(rec.sourceProductId);
      const row = existing.get(pid);
      const ev = evaluateStaged(rec, source);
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
        const conflict = product ? computeConflict(rec, row.title, product) : null;
        await db.sourceProduct.update({
          where: { id: row.id },
          data: { ...common, conflict: conflict ? (conflict as unknown as Prisma.InputJsonValue) : Prisma.DbNull },
        });
        result.updated++;
        if (conflict) {
          result.conflicts++;
          logs.push({
            level: "WARN",
            action: "CONFLICT",
            message: `Source changed after import: ${Object.keys(conflict).join(", ")}`,
            data: conflict,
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
      } else if (!preserved.includes("duplicate_resolved")) {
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
        await db.sourceProduct.create({ data: { ...data, sourceProductId: pid, sourceId: source.id } });
        result.created++;
      }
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
    const message = e instanceof Error ? e.message : String(e);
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
    const ev = evaluateStaged(row.data as unknown as SourceRecord, source);
    if (ev.status !== row.status) {
      await db.sourceProduct.update({ where: { id: row.id }, data: { status: ev.status } });
      changed++;
    }
  }
  return changed;
}
