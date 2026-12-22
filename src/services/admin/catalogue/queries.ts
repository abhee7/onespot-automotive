// Read helpers for the admin catalogue screens. All take a Prisma client; none mutate.
import { Prisma } from "../../../generated/prisma/client";
import type { CatalogueImportStatus } from "../../../generated/prisma/enums";
import { previewFitment } from "./fitment-db";
import { mapRecord } from "./evaluate";
import { SOURCE_KEY, type Db, type SourceRecord } from "./types";

/** Batch kinds written by the Race Dynamics tools (they carry no source id). */
const ECU_KINDS = ["POWERTRONIC_", "FUELX_"] as const;

/**
 * Batches of one manufacturer. Batches without a source (image uploads, publishing) are shown with the default source,
 * except the ones written by the Race Dynamics tools.
 */
export function batchWhere(sourceKey: string): Prisma.ImportBatchWhereInput {
  const ecuKinds = ECU_KINDS.map((k) => ({ kind: { startsWith: k } }));
  return sourceKey === SOURCE_KEY
    ? { OR: [{ source: { is: { key: sourceKey } } }, { sourceId: null, NOT: { OR: ecuKinds } }] }
    : { OR: [{ source: { is: { key: sourceKey } } }, { sourceId: null, OR: ecuKinds }] };
}

const duplicateWhere: Prisma.SourceProductWhereInput = { OR: [{ duplicateOfId: { not: null } }, { reviewFlags: { has: "possible_duplicate" } }] };

export async function getCatalogueSummary(db: Db, sourceKey: string = SOURCE_KEY) {
  const mine: Prisma.SourceProductWhereInput = { source: { key: sourceKey } };
  const source = await db.catalogueSource.findUnique({
    where: { key: sourceKey },
    select: { id: true, key: true, name: true, baseUrl: true, imagesAuthorized: true, descriptionsAuthorized: true, authorizationNote: true, authorizedAt: true, authorizedById: true },
  });
  const grouped = await db.sourceProduct.groupBy({ by: ["status"], where: mine, _count: { _all: true } });
  const byStatus: Record<string, number> = {};
  for (const g of grouped) byStatus[g.status] = g._count._all;
  const flagged = (f: string) => db.sourceProduct.count({ where: { ...mine, reviewFlags: { has: f } } });
  const [lastBatch, duplicates, conflicts, productsByStatus, imagesByPermission, linked, covered, newKits] = await Promise.all([
    db.importBatch.findFirst({ where: batchWhere(sourceKey), orderBy: { startedAt: "desc" } }),
    db.sourceProduct.count({ where: { AND: [mine, duplicateWhere] } }),
    db.sourceProduct.count({ where: { AND: [mine, { conflict: { not: Prisma.DbNull } }, { conflict: { not: Prisma.JsonNull } }] } }),
    db.product.groupBy({ by: ["status"], where: { sourceRecord: { is: mine } }, _count: { _all: true } }),
    db.productImage.groupBy({ by: ["permission"], where: { product: { sourceRecord: { is: mine } } }, _count: { _all: true } }),
    flagged("linked_existing_listing"),
    flagged("covered_by_fitments"),
    db.sourceProduct.count({ where: { ...mine, reviewFlags: { has: "link_checked" }, NOT: { reviewFlags: { hasSome: ["linked_existing_listing", "covered_by_fitments"] } } } }),
  ]);
  return {
    source,
    totalStaged: Object.values(byStatus).reduce((a, b) => a + b, 0),
    byStatus,
    duplicates,
    conflicts,
    /** result of comparing the official records with what Onespot already lists (Race Dynamics only) */
    links: { linked, covered, newKits },
    productsByStatus: Object.fromEntries(productsByStatus.map((g) => [g.status, g._count._all])),
    imagesByPermission: Object.fromEntries(imagesByPermission.map((g) => [g.permission, g._count._all])),
    lastBatch,
  };
}

export type ListStagedParams = {
  sourceKey?: string;
  status?: CatalogueImportStatus;
  q?: string;
  flag?: string;
  duplicate?: boolean;
  page?: number;
  perPage?: number;
};

export async function listStaged(db: Db, p: ListStagedParams = {}) {
  const perPage = Math.min(Math.max(p.perPage ?? 25, 1), 200);
  const page = Math.max(p.page ?? 1, 1);
  const where: Prisma.SourceProductWhereInput = {
    source: { key: p.sourceKey ?? SOURCE_KEY },
    ...(p.status ? { status: p.status } : {}),
    ...(p.flag ? { reviewFlags: { has: p.flag } } : {}),
    ...(p.duplicate === undefined ? {} : { AND: [p.duplicate ? duplicateWhere : { NOT: duplicateWhere }] }),
    ...(p.q?.trim()
      ? { OR: [{ title: { contains: p.q.trim(), mode: "insensitive" } }, { handle: { contains: p.q.trim(), mode: "insensitive" } }, { sourceProductId: p.q.trim() }] }
      : {}),
  };
  const [total, items] = await Promise.all([
    db.sourceProduct.count({ where }),
    db.sourceProduct.findMany({
      where,
      orderBy: [{ title: "asc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        id: true, sourceProductId: true, handle: true, sourceUrl: true, title: true, vendor: true, productType: true, status: true, reviewFlags: true,
        variantCount: true, imageCount: true, sourcePriceMin: true, sourcePriceMax: true, duplicateOfId: true, productId: true, error: true, importedAt: true, extractedAt: true,
      },
    }),
  ]);
  return { items, total, page, perPage, pages: Math.max(1, Math.ceil(total / perPage)) };
}

/** Full staged row + preview of the Onespot product it would become + matched motorcycles + duplicate. */
export async function getStaged(db: Db, id: string) {
  const row = await db.sourceProduct.findUnique({ where: { id }, include: { source: true } });
  if (!row) return null;
  const rec = row.data as unknown as SourceRecord;
  const preview = mapRecord(rec, row.source);
  const [fitment, duplicate, product, logs] = await Promise.all([
    previewFitment(db, preview.fitment.entries),
    row.duplicateOfId ? db.product.findUnique({ where: { id: row.duplicateOfId }, select: { id: true, name: true, slug: true, sku: true, status: true, sourceUrl: true } }) : null,
    row.productId
      ? db.product.findUnique({
          where: { id: row.productId },
          include: { variants: { orderBy: { position: "asc" } }, images: { orderBy: { sortOrder: "asc" } }, compatibility: { include: { motorcycle: { include: { brand: true } } } } },
        })
      : null,
    db.importLog.findMany({ where: { sourceProductId: id }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const { source, ...staged } = row;
  return {
    staged,
    source: { id: source.id, key: source.key, name: source.name, imagesAuthorized: source.imagesAuthorized, descriptionsAuthorized: source.descriptionsAuthorized },
    preview,
    matchedMotorcycles: fitment,
    duplicate,
    product,
    logs,
  };
}

export async function listBatches(db: Db, limit = 50, sourceKey: string = SOURCE_KEY) {
  return db.importBatch.findMany({ where: batchWhere(sourceKey), orderBy: { startedAt: "desc" }, take: Math.min(limit, 200), include: { user: { select: { name: true } } } });
}

/** `batchId` shows that batch whatever its source; otherwise the log of one manufacturer plus entries that belong to none. */
export async function listLogs(db: Db, p: { sourceKey?: string; batchId?: string; level?: "INFO" | "WARN" | "ERROR"; page?: number; perPage?: number } = {}) {
  const perPage = Math.min(Math.max(p.perPage ?? 50, 1), 200);
  const page = Math.max(p.page ?? 1, 1);
  const sourceKey = p.sourceKey ?? SOURCE_KEY;
  const where: Prisma.ImportLogWhereInput = {
    ...(p.batchId
      ? { batchId: p.batchId }
      : { OR: [{ batch: { is: batchWhere(sourceKey) } }, { batchId: null, OR: [{ sourceProductId: null }, { sourceProduct: { is: { source: { key: sourceKey } } } }] }] }),
    ...(p.level ? { level: p.level } : {}),
  };
  const [total, items] = await Promise.all([
    db.importLog.count({ where }),
    db.importLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage }),
  ]);
  return { items, total, page, perPage, pages: Math.max(1, Math.ceil(total / perPage)) };
}
