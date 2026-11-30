// Read helpers for the admin catalogue screens. All take a Prisma client; none mutate.
import { Prisma } from "../../../generated/prisma/client";
import type { CatalogueImportStatus } from "../../../generated/prisma/enums";
import { previewFitment } from "./fitment-db";
import { mapSourceToProduct } from "./normalise";
import { SOURCE_KEY, type Db, type SourceRecord } from "./types";

export async function getCatalogueSummary(db: Db) {
  const source = await db.catalogueSource.findUnique({
    where: { key: SOURCE_KEY },
    select: { id: true, key: true, name: true, baseUrl: true, imagesAuthorized: true, descriptionsAuthorized: true, authorizationNote: true, authorizedAt: true, authorizedById: true },
  });
  const grouped = await db.sourceProduct.groupBy({ by: ["status"], _count: { _all: true } });
  const byStatus: Record<string, number> = {};
  for (const g of grouped) byStatus[g.status] = g._count._all;
  const [lastBatch, duplicates, conflicts, productsByStatus, imagesByPermission] = await Promise.all([
    db.importBatch.findFirst({ orderBy: { startedAt: "desc" } }),
    db.sourceProduct.count({ where: { duplicateOfId: { not: null } } }),
    db.sourceProduct.count({ where: { AND: [{ conflict: { not: Prisma.DbNull } }, { conflict: { not: Prisma.JsonNull } }] } }),
    db.product.groupBy({ by: ["status"], _count: { _all: true } }),
    db.productImage.groupBy({ by: ["permission"], _count: { _all: true } }),
  ]);
  return {
    source,
    totalStaged: Object.values(byStatus).reduce((a, b) => a + b, 0),
    byStatus,
    duplicates,
    conflicts,
    productsByStatus: Object.fromEntries(productsByStatus.map((g) => [g.status, g._count._all])),
    imagesByPermission: Object.fromEntries(imagesByPermission.map((g) => [g.permission, g._count._all])),
    lastBatch,
  };
}

export type ListStagedParams = {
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
    ...(p.status ? { status: p.status } : {}),
    ...(p.flag ? { reviewFlags: { has: p.flag } } : {}),
    ...(p.duplicate === true ? { duplicateOfId: { not: null } } : p.duplicate === false ? { duplicateOfId: null } : {}),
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
  const preview = mapSourceToProduct(rec, row.source);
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

export async function listBatches(db: Db, limit = 50) {
  return db.importBatch.findMany({ orderBy: { startedAt: "desc" }, take: Math.min(limit, 200), include: { user: { select: { name: true } } } });
}

export async function listLogs(db: Db, p: { batchId?: string; level?: "INFO" | "WARN" | "ERROR"; page?: number; perPage?: number } = {}) {
  const perPage = Math.min(Math.max(p.perPage ?? 50, 1), 200);
  const page = Math.max(p.page ?? 1, 1);
  const where: Prisma.ImportLogWhereInput = { ...(p.batchId ? { batchId: p.batchId } : {}), ...(p.level ? { level: p.level } : {}) };
  const [total, items] = await Promise.all([
    db.importLog.count({ where }),
    db.importLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage }),
  ]);
  return { items, total, page, perPage, pages: Math.max(1, Math.ceil(total / perPage)) };
}
