import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { cloudinaryConfigured } from "./storage";

/** Per-row extras for the staged table that listStaged() does not select: thumbnail, fitment count, linked product. */
export async function getStagedRowExtras(ids: string[], productIds: string[]) {
  const [rows, products] = await Promise.all([
    ids.length
      ? db.$queryRaw<{ id: string; thumb: string | null; fitment: number }[]>(Prisma.sql`
          SELECT "id",
                 data->'images'->0->>'url' AS thumb,
                 CASE WHEN jsonb_typeof(data->'fitment') = 'object' THEN (CASE WHEN data->'fitment'->>'model' IS NULL THEN 0 ELSE 1 END)
                      WHEN jsonb_typeof(data->'compatibility') = 'array' THEN jsonb_array_length(data->'compatibility') ELSE 0 END AS fitment
          FROM "SourceProduct" WHERE "id" IN (${Prisma.join(ids)})`)
      : Promise.resolve([]),
    productIds.length ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true, status: true } }) : Promise.resolve([]),
  ]);
  return {
    byId: Object.fromEntries(rows.map((r) => [r.id, { thumb: r.thumb, fitment: Number(r.fitment) }])),
    products: Object.fromEntries(products.map((p) => [p.id, { name: p.name, status: p.status as string }])),
  };
}

/** Flags used by the staged rows of one manufacturer. */
export async function listReviewFlags(sourceKey: string): Promise<string[]> {
  const rows = await db.$queryRaw<{ f: string }[]>(Prisma.sql`
    SELECT DISTINCT unnest(p."reviewFlags") AS f FROM "SourceProduct" p JOIN "CatalogueSource" s ON s."id" = p."sourceId" WHERE s."key" = ${sourceKey} ORDER BY 1`);
  return rows.map((r) => r.f);
}

export function isCloudinaryConfigured() {
  return cloudinaryConfigured();
}

export async function getRecentImportActivity(take = 6) {
  const rows = await db.importLog.findMany({ orderBy: { createdAt: "desc" }, take, select: { id: true, level: true, action: true, message: true, createdAt: true } });
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}
