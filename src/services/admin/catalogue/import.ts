// Import: READY_TO_IMPORT staged rows -> DRAFT / NEEDS_REVIEW Onespot products. Per-item transactions, resumable.
import { Prisma } from "../../../generated/prisma/client";
import type { SourceProduct } from "../../../generated/prisma/client";
import { importEcuRecords } from "./ecu-import";
import { getSourceDef } from "./sources";
import { createCompatibility, resolveMotorcycles } from "./fitment-db";
import { finishBatch, startBatch, writeLog, writeLogs, type LogInput } from "./logs";
import { mapSourceToProduct, PRODUCT_REVIEW_FLAGS, uniqueSlug } from "./normalise";
import { SOURCE_KEY, type SourceRecord } from "./types";
import type { PrismaClient } from "../../../generated/prisma/client";

export type ImportResult = {
  batchId: string;
  requested: number;
  imported: number;
  skipped: number;
  failed: number;
  variants: number;
  images: number;
  fitment: number;
  motorcyclesCreatedInactive: number;
  errors: { stagedId: string; title: string; error: string }[];
};

type ImportedItem = { productId: string; variants: number; images: number; fitment: number; motosCreated: number; logs: LogInput[]; flags: string[]; productStatus: "DRAFT" | "NEEDS_REVIEW" };

/** Picks a Product.sku that is unique; returns the sku and whether it was generated. */
export function pickProductSku(candidates: (string | null)[], handle: string, taken: Set<string>): { sku: string; generated: boolean } {
  for (const c of candidates) {
    const s = (c ?? "").trim();
    if (s && !taken.has(s)) return { sku: s, generated: false };
  }
  const base = `RRP-${handle.toUpperCase()}`;
  let sku = base;
  let i = 2;
  while (taken.has(sku)) sku = `${base}-${i++}`;
  return { sku, generated: true };
}

async function importOne(db: PrismaClient, staged: SourceProduct, source: { id: string; name: string; brandSlug: string | null; imagesAuthorized: boolean; descriptionsAuthorized: boolean }, userId: string | null | undefined, batchId: string): Promise<ImportedItem> {
  const rec = staged.data as unknown as SourceRecord;
  const m = mapSourceToProduct(rec, source);

  return db.$transaction(
    async (tx) => {
      const category = await tx.category.findUnique({ where: { slug: m.categorySlug }, select: { id: true } });
      if (!category) throw new Error(`Category "${m.categorySlug}" does not exist — run the seed first.`);
      const brandSlug = m.brandSlug ?? source.brandSlug;
      const brand = brandSlug ? await tx.brand.findUnique({ where: { slug: brandSlug }, select: { id: true } }) : null;

      const flags = new Set<string>(m.flags);
      for (const f of staged.reviewFlags) flags.add(f);

      // slug
      const slugBase = m.handle;
      const similar = await tx.product.findMany({ where: { slug: { startsWith: slugBase } }, select: { slug: true } });
      const slug = uniqueSlug(slugBase, new Set(similar.map((s) => s.slug)));

      // SKUs
      const variantSkuCandidates = m.variants.map((v) => v.sku).filter((s): s is string => !!s);
      const existingProductSkus = await tx.product.findMany({ where: { sku: { in: [...variantSkuCandidates, `RRP-${m.handle.toUpperCase()}`] } }, select: { sku: true } });
      const { sku, generated } = pickProductSku(m.variants.map((v) => v.sku), m.handle, new Set(existingProductSkus.map((s) => s.sku)));
      if (generated) flags.add("generated_sku");

      const existingVariantSkus = new Set(
        (await tx.productVariant.findMany({ where: { sku: { in: variantSkuCandidates } }, select: { sku: true } })).map((v) => v.sku as string),
      );
      const usedSkus = new Set<string>();
      const variantRows = m.variants.map((v) => {
        let vsku = v.sku;
        if (vsku && (existingVariantSkus.has(vsku) || usedSkus.has(vsku))) {
          flags.add("variant_sku_collision");
          vsku = null;
        }
        if (vsku) usedSkus.add(vsku);
        return { ...v, sku: vsku };
      });

      const productStatus: "DRAFT" | "NEEDS_REVIEW" = [...flags].some((f) => PRODUCT_REVIEW_FLAGS.has(f)) ? "NEEDS_REVIEW" : "DRAFT";
      const imgPermission = source.imagesAuthorized ? "AUTHORIZED" : "AWAITING_PERMISSION";

      const product = await tx.product.create({
        data: {
          name: m.name,
          slug,
          sku,
          shortDescription: m.shortDescription,
          description: m.description,
          price: 0,
          priceApproved: false,
          stock: 0,
          specs: m.specs as unknown as Prisma.InputJsonValue,
          tags: m.tags,
          isSample: false,
          status: productStatus,
          categoryId: category.id,
          brandId: brand?.id ?? null,
          sourceName: source.name,
          sourceUrl: rec.sourceUrl,
          sourceProductId: String(rec.sourceProductId),
          sourceDescriptionHtml: m.sourceDescriptionHtml,
          sourcePrice: m.sourcePrice,
          sourceCompareAtPrice: m.sourceCompareAtPrice,
          sourceCurrency: "INR",
          sourceExtractedAt: new Date(rec.extractedAt),
          variants: {
            create: variantRows.map((v) => ({
              title: v.title,
              sku: v.sku,
              options: v.options as Prisma.InputJsonValue,
              position: v.position,
              price: 0,
              stock: 0,
              weightGrams: v.weightGrams,
              sourceVariantId: v.sourceVariantId,
              sourcePrice: v.sourcePrice,
              sourceCompareAtPrice: v.sourceCompareAtPrice,
              sourceAvailable: v.sourceAvailable,
            })),
          },
          images: {
            create: m.images.map((im) => ({
              url: im.url,
              sourceUrl: im.sourceUrl,
              alt: im.alt,
              sortOrder: im.sortOrder,
              width: im.width,
              height: im.height,
              permission: imgPermission as "AUTHORIZED" | "AWAITING_PERMISSION",
            })),
          },
        },
        select: { id: true },
      });

      const logs: LogInput[] = [];
      const { resolved, logs: fitLogs } = await resolveMotorcycles(tx, m.fitment.entries, { userId, batchId, productId: product.id, sourceProductId: staged.id });
      logs.push(...fitLogs);
      const fitment = await createCompatibility(tx, product.id, resolved, rec.sourceUrl);
      if (m.fitment.unclear.length) {
        logs.push({ level: "WARN", action: "FITMENT", message: `Fitment unclear — skipped: ${m.fitment.unclear.join("; ")}`, productId: product.id, sourceProductId: staged.id, userId, batchId });
      }
      if (generated) logs.push({ action: "IMPORT", message: `Generated internal SKU ${sku} (source had no usable SKU)`, productId: product.id, sourceProductId: staged.id, userId, batchId });

      await tx.sourceProduct.update({
        where: { id: staged.id },
        data: { productId: product.id, status: "IMPORTED", importedAt: new Date(), error: null, reviewFlags: [...flags], duplicateOfId: null },
      });
      return {
        productId: product.id,
        variants: variantRows.length,
        images: m.images.length,
        fitment,
        motosCreated: resolved.filter((r) => r.created).length,
        logs,
        flags: [...flags],
        productStatus,
      };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

export async function importSelected(db: PrismaClient, stagedIds: string[], userId?: string | null): Promise<ImportResult> {
  const ids = [...new Set(stagedIds)];
  const rows = await db.sourceProduct.findMany({ where: { id: { in: ids } }, include: { source: true }, orderBy: { title: "asc" } });
  const sourceId = rows[0]?.sourceId ?? null;
  const batch = await startBatch(db, "IMPORT", { sourceId, userId, total: ids.length });
  const res: ImportResult = { batchId: batch.id, requested: ids.length, imported: 0, skipped: 0, failed: 0, variants: 0, images: 0, fitment: 0, motorcyclesCreatedInactive: 0, errors: [] };

  const ecu = new Map<string, { source: (typeof rows)[number]["source"]; rows: typeof rows }>();
  for (const staged of rows) {
    // resumable: already imported rows are skipped; only READY rows are imported
    if (staged.productId && (staged.status === "IMPORTED" || staged.status === "PUBLISHED")) {
      res.skipped++;
      continue;
    }
    if (staged.status !== "READY_TO_IMPORT" && staged.status !== "FAILED") {
      res.skipped++;
      await writeLog(db, { level: "WARN", action: "IMPORT", message: `Skipped: status is ${staged.status}, not READY_TO_IMPORT`, sourceProductId: staged.id, userId, batchId: batch.id });
      continue;
    }
    if (staged.duplicateOfId && !staged.reviewFlags.includes("duplicate_resolved")) {
      res.skipped++;
      await writeLog(db, { level: "WARN", action: "IMPORT", message: "Skipped: unresolved possible duplicate", sourceProductId: staged.id, userId, batchId: batch.id });
      continue;
    }
    if (getSourceDef(staged.source.key).kind === "ECU") {
      const group = ecu.get(staged.sourceId) ?? { source: staged.source, rows: [] };
      group.rows.push(staged);
      ecu.set(staged.sourceId, group);
      continue;
    }
    try {
      const item = await importOne(db, staged, staged.source, userId, batch.id);
      res.imported++;
      res.variants += item.variants;
      res.images += item.images;
      res.fitment += item.fitment;
      res.motorcyclesCreatedInactive += item.motosCreated;
      await writeLogs(db, [
        { action: "IMPORT", message: `Imported as ${item.productStatus} (${item.variants} variants, ${item.images} images, ${item.fitment} fitment rows)`, productId: item.productId, sourceProductId: staged.id, userId, batchId: batch.id, data: { flags: item.flags } },
        ...item.logs,
      ]);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      res.failed++;
      res.errors.push({ stagedId: staged.id, title: staged.title, error: message });
      await db.sourceProduct.update({ where: { id: staged.id }, data: { status: "FAILED", error: message.slice(0, 1000) } });
      await writeLog(db, { level: "ERROR", action: "IMPORT", message: `Import failed: ${message}`.slice(0, 1000), sourceProductId: staged.id, userId, batchId: batch.id });
    }
  }

  // PowerTRONIC / FuelX rows: written in chunks (see ecu-import.ts), reported in the same batch
  for (const { source, rows: group } of ecu.values()) {
    try {
      const r = await importEcuRecords(db, group, { source, userId: userId ?? null, batchId: batch.id });
      res.imported += r.imported.length;
      for (const i of r.imported) {
        res.images += i.images;
        res.fitment += i.fitment;
      }
      for (const f of r.failed) {
        res.failed++;
        res.errors.push(f);
        await db.sourceProduct.update({ where: { id: f.stagedId }, data: { status: "FAILED", error: f.error.slice(0, 1000) } });
      }
      await writeLogs(db, [
        ...r.imported.map((i) => ({ action: "IMPORT", message: `Imported as DRAFT (${i.images} images, ${i.fitment} fitment)`, productId: i.productId, sourceProductId: i.stagedId, userId, batchId: batch.id })),
        ...r.failed.map((f) => ({ level: "ERROR" as const, action: "IMPORT", message: `Import failed: ${f.error}`, sourceProductId: f.stagedId, userId, batchId: batch.id })),
        ...r.logs,
      ]);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      res.failed += group.length;
      for (const s of group) res.errors.push({ stagedId: s.id, title: s.title, error: message });
      await writeLog(db, { level: "ERROR", action: "IMPORT", message: `Import of ${group.length} ${source.name} rows stopped: ${message}`.slice(0, 1000), userId, batchId: batch.id });
    }
  }

  await finishBatch(db, batch.id, {
    succeeded: res.imported,
    failed: res.failed,
    processed: res.imported + res.failed + res.skipped,
    notes: `${res.imported} imported, ${res.skipped} skipped, ${res.failed} failed`,
  });
  return res;
}

/** `sourceKey` limits the run to one manufacturer; Red Rooster remains the default so existing callers import what they did before. */
export async function importAllReady(db: PrismaClient, userId?: string | null, sourceKey: string = SOURCE_KEY, productTypes?: string[]): Promise<ImportResult> {
  const ready = await db.sourceProduct.findMany({
    where: { source: { key: getSourceDef(sourceKey).key }, status: "READY_TO_IMPORT", ...(productTypes ? { productType: { in: productTypes } } : {}), OR: [{ duplicateOfId: null }, { reviewFlags: { has: "duplicate_resolved" } }] },
    select: { id: true },
  });
  return importSelected(db, ready.map((r) => r.id), userId);
}
