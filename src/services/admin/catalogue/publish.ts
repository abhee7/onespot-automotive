// Publishing gates and lifecycle. Storefront revalidation is done by the server actions (Next-only).
import type { PrismaClient } from "../../../generated/prisma/client";
import { FAMILY_PRODUCT_BLOCKED, getPublishCheck, isFamilySku, setProductStatus } from "../powertronic-gate";
import { canPublish } from "../pricing";
import { finishBatch, startBatch, writeLogs, type LogInput } from "./logs";
import type { Db } from "./types";

/**
 * Publish check for any product. A motorcycle-specific ECU listing also has to pass the rules of its fitment (verified
 * compatibility and generation, not a duplicate); the hidden family products are never published.
 */
export async function canPublishProduct(db: Db, productId: string): Promise<{ ok: boolean; missing: string[] }> {
  const p = await db.product.findUnique({
    where: { id: productId },
    select: {
      sku: true,
      powertronicListing: { select: { id: true } },
      status: true,
      price: true,
      priceApproved: true,
      description: true,
      categoryId: true,
      variants: { select: { isActive: true, price: true } },
      images: { select: { permission: true } },
    },
  });
  if (!p) return { ok: false, missing: ["Product not found"] };
  if (isFamilySku(p.sku)) return { ok: false, missing: [FAMILY_PRODUCT_BLOCKED] };
  if (p.powertronicListing) {
    const r = await getPublishCheck(db, p.powertronicListing.id);
    return { ok: r.ok, missing: r.reasons };
  }
  return canPublish(p);
}

const statusSelect = { id: true, sku: true, name: true, status: true, powertronicListing: { select: { id: true } } } as const;

export type PublishResult = { batchId: string; published: number; blocked: { productId: string; name: string; missing: string[] }[] };

export async function publishProducts(db: PrismaClient, ids: string[], userId?: string | null): Promise<PublishResult> {
  const batch = await startBatch(db, "PUBLISH", { userId, total: ids.length, notes: "publish" });
  const blocked: PublishResult["blocked"] = [];
  const logs: LogInput[] = [];
  let published = 0;
  for (const id of [...new Set(ids)]) {
    const prod = await db.product.findUnique({ where: { id }, select: statusSelect });
    const check = await db.$transaction(async (tx) => {
      const c = await canPublishProduct(tx, id);
      if (c.ok && prod) await setProductStatus(tx, prod, "PUBLISHED", prod.powertronicListing?.id ?? null, { userId: userId ?? null, note: "Published on the Products screen", batchId: batch.id });
      return c;
    });
    if (!check.ok) {
      blocked.push({ productId: id, name: prod?.name ?? id, missing: check.missing });
      logs.push({ level: "WARN", action: "PUBLISH", message: `Publish blocked: ${check.missing.join("; ")}`, productId: id, userId, batchId: batch.id });
      continue;
    }
    published++;
    logs.push({ action: "PUBLISH", message: "Published", productId: id, userId, batchId: batch.id });
  }
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, { succeeded: published, failed: blocked.length, processed: ids.length });
  return { batchId: batch.id, published, blocked };
}

async function setLifecycle(db: PrismaClient, ids: string[], userId: string | null | undefined, kind: "UNPUBLISH" | "ARCHIVE") {
  const batch = await startBatch(db, "PUBLISH", { userId, total: ids.length, notes: kind.toLowerCase() });
  const logs: LogInput[] = [];
  let done = 0;
  for (const id of [...new Set(ids)]) {
    const p = await db.product.findUnique({ where: { id }, select: statusSelect });
    if (!p) continue;
    const to = kind === "UNPUBLISH" ? "DRAFT" : "ARCHIVED";
    await db.$transaction((tx) => setProductStatus(tx, p, to, p.powertronicListing?.id ?? null, { userId: userId ?? null, note: `${kind === "UNPUBLISH" ? "Unpublished" : "Archived"} on the Products screen`, batchId: batch.id }));
    done++;
    logs.push({ action: kind, message: kind === "UNPUBLISH" ? "Unpublished (back to DRAFT)" : "Archived", productId: id, userId, batchId: batch.id, data: { from: p.status } });
  }
  await writeLogs(db, logs);
  await finishBatch(db, batch.id, { succeeded: done, failed: 0, processed: ids.length });
  return { batchId: batch.id, count: done };
}

export const unpublishProducts = (db: PrismaClient, ids: string[], userId?: string | null) => setLifecycle(db, ids, userId, "UNPUBLISH");
export const archiveProducts = (db: PrismaClient, ids: string[], userId?: string | null) => setLifecycle(db, ids, userId, "ARCHIVE");
