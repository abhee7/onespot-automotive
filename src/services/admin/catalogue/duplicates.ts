// Duplicate detection of staged rows against existing Onespot products. Never auto-merges.
import { normaliseTitle } from "./normalise";
import type { Db } from "./types";

export type DuplicateCandidate = {
  id: string;
  name: string;
  sku: string;
  sourceUrl: string | null;
  sourceName: string | null;
  sourceProductId: string | null;
  variantSkus: string[];
  variantSourceIds: string[];
};

export type StagedIdentity = {
  sourceUrl: string;
  sourceProductId: string;
  sourceName: string;
  title: string;
  variantSourceIds: string[];
  skus: string[];
  /** product already linked to this staged row (never a duplicate of itself) */
  ownProductId?: string | null;
};

export type DuplicateMatch = { productId: string; reason: "sourceUrl" | "sourceProductId" | "variantSourceId" | "sku" | "title" };

export type DuplicateIndex = { candidates: DuplicateCandidate[] };

/** Pure matching in the documented order: sourceUrl -> sourceProductId -> variant id -> SKU -> normalised title. */
export function matchDuplicate(staged: StagedIdentity, candidates: DuplicateCandidate[]): DuplicateMatch | null {
  const pool = candidates.filter((c) => c.id !== staged.ownProductId);

  const byUrl = pool.find((c) => c.sourceUrl && c.sourceUrl === staged.sourceUrl);
  if (byUrl) return { productId: byUrl.id, reason: "sourceUrl" };

  const byPid = pool.find((c) => c.sourceProductId && c.sourceProductId === staged.sourceProductId && c.sourceName === staged.sourceName);
  if (byPid) return { productId: byPid.id, reason: "sourceProductId" };

  const vids = new Set(staged.variantSourceIds);
  const byVid = pool.find((c) => c.variantSourceIds.some((v) => vids.has(v)));
  if (byVid) return { productId: byVid.id, reason: "variantSourceId" };

  const skus = new Set(staged.skus.map((s) => s.trim().toUpperCase()).filter(Boolean));
  if (skus.size) {
    const bySku = pool.find((c) => skus.has(c.sku.trim().toUpperCase()) || c.variantSkus.some((s) => skus.has(s.trim().toUpperCase())));
    if (bySku) return { productId: bySku.id, reason: "sku" };
  }

  // Title: only against products that did NOT come from this same source. Two different source products
  // with the same title once finishes are stripped (e.g. "Atlas - Black" / "Atlas - Polish") are distinct items.
  const t = normaliseTitle(staged.title);
  if (t) {
    const byTitle = pool.find((c) => c.sourceName !== staged.sourceName && normaliseTitle(c.name) === t);
    if (byTitle) return { productId: byTitle.id, reason: "title" };
  }
  return null;
}

export async function loadDuplicateIndex(db: Db): Promise<DuplicateIndex> {
  const rows = await db.product.findMany({
    select: {
      id: true,
      name: true,
      sku: true,
      sourceUrl: true,
      sourceName: true,
      sourceProductId: true,
      variants: { select: { sku: true, sourceVariantId: true } },
    },
  });
  return {
    candidates: rows.map((r) => ({
      id: r.id,
      name: r.name,
      sku: r.sku,
      sourceUrl: r.sourceUrl,
      sourceName: r.sourceName,
      sourceProductId: r.sourceProductId,
      variantSkus: r.variants.map((v) => v.sku).filter((s): s is string => !!s),
      variantSourceIds: r.variants.map((v) => v.sourceVariantId).filter((s): s is string => !!s),
    })),
  };
}

export function findDuplicateIn(index: DuplicateIndex, staged: StagedIdentity): DuplicateMatch | null {
  return matchDuplicate(staged, index.candidates);
}

export async function findDuplicate(db: Db, staged: StagedIdentity): Promise<DuplicateMatch | null> {
  return findDuplicateIn(await loadDuplicateIndex(db), staged);
}
