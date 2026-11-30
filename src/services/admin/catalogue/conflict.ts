// Re-sync conflict detection for already-imported rows: compares incoming SOURCE fields to the linked
// Product's source* fields. Onespot fields are never compared or modified. Pure.
import { cleanText, parsePriceInr } from "./normalise";
import type { SourceRecord } from "./types";

export type LinkedProductSource = {
  sourceDescriptionHtml: string | null;
  sourcePrice: number | null;
  sourceCompareAtPrice: number | null;
  images: { sourceUrl: string | null; sortOrder: number }[];
  variants: { sourceVariantId: string | null; title: string; sourcePrice: number | null; sourceCompareAtPrice: number | null }[];
};

export type Conflict = Record<string, { before: unknown; after: unknown }>;

const norm = (s: string | null | undefined) => (s ?? "").trim();

export function computeConflict(rec: SourceRecord, previousTitle: string, linked: LinkedProductSource): Conflict | null {
  const c: Conflict = {};

  if (cleanText(rec.title) !== cleanText(previousTitle)) c.title = { before: previousTitle, after: rec.title };

  if (norm(rec.sourceDescriptionHtml) !== norm(linked.sourceDescriptionHtml)) {
    c.description = { before: linked.sourceDescriptionHtml, after: rec.sourceDescriptionHtml ?? null };
  }

  const prices = (rec.variants ?? []).map((v) => parsePriceInr(v.price)).filter((p): p is number => p !== null && p > 0);
  const compares = (rec.variants ?? []).map((v) => parsePriceInr(v.compareAtPrice)).filter((p): p is number => p !== null && p > 0);
  const minPrice = prices.length ? Math.min(...prices) : null;
  const minCompare = compares.length ? Math.min(...compares) : null;
  if (minPrice !== linked.sourcePrice) c.sourcePrice = { before: linked.sourcePrice, after: minPrice };
  if (minCompare !== linked.sourceCompareAtPrice) c.sourceCompareAtPrice = { before: linked.sourceCompareAtPrice, after: minCompare };

  const newImages = [...(rec.images ?? [])].sort((a, b) => a.position - b.position).map((i) => i.url);
  const oldImages = [...linked.images].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.sourceUrl ?? "");
  if (JSON.stringify(newImages) !== JSON.stringify(oldImages)) c.images = { before: oldImages, after: newImages };

  const newVar = new Map((rec.variants ?? []).map((v) => [String(v.sourceVariantId), { title: v.title, price: parsePriceInr(v.price), compareAtPrice: parsePriceInr(v.compareAtPrice) }]));
  const oldVar = new Map(
    linked.variants.filter((v) => v.sourceVariantId).map((v) => [v.sourceVariantId as string, { title: v.title, price: v.sourcePrice, compareAtPrice: v.sourceCompareAtPrice }]),
  );
  const added = [...newVar.keys()].filter((k) => !oldVar.has(k));
  const removed = [...oldVar.keys()].filter((k) => !newVar.has(k));
  const changed = [...newVar.keys()].filter((k) => {
    const o = oldVar.get(k);
    const n = newVar.get(k)!;
    return o && (o.title !== n.title || o.price !== n.price || o.compareAtPrice !== n.compareAtPrice);
  });
  if (added.length || removed.length || changed.length) c.variants = { before: { removed, changed: changed.map((k) => ({ id: k, ...oldVar.get(k) })) }, after: { added, changed: changed.map((k) => ({ id: k, ...newVar.get(k) })) } };

  return Object.keys(c).length ? c : null;
}
