import "server-only";
import { headers } from "next/headers";

// Sliding-window limiter for public storefront actions (enquiries, demo orders).
// In-memory = per server instance; swap for Redis/Upstash on multi-instance hosting.
const g = globalThis as unknown as { __onespotHits?: Map<string, number[]> };
const hits = (g.__onespotHits ??= new Map<string, number[]>());

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** Records a hit and returns true when `key` exceeded `max` hits within `windowMs`. */
export function overLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) {
    // opportunistic cleanup so the map can't grow unbounded
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return list.length > max;
}
