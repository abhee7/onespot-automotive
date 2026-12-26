import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { captureServerFailure } from "@/lib/monitoring/server";
import { requestMeta } from "@/lib/request-meta";

// Counters shared by every server instance: Upstash Redis when it is configured, otherwise the database.
// Never in memory: serverless instances do not share memory and forget it when they restart.

export type LimitResult = { limited: boolean; count: number; retryAfterSec: number };

export async function clientIp(): Promise<string> {
  return (await requestMeta()).ip;
}

/** Emails and addresses are hashed, so the counters hold no personal data. */
export function limitKey(scope: string, ...parts: string[]): string {
  return `${scope}:${createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 32)}`;
}

async function redis(commands: (string | number)[][]): Promise<unknown[] | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/multi-exec`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return ((await res.json()) as { result: unknown }[]).map((r) => r.result);
  } catch (e) {
    // the database still counts, so a Redis outage never switches limits off
    console.error("[rate-limit] Redis unavailable, using the database", e instanceof Error ? e.message : "unknown error");
    captureServerFailure("rate-limit.redis", e);
    return null;
  }
}

async function increment(key: string, windowMs: number): Promise<{ count: number; ttlMs: number }> {
  const r = await redis([
    ["INCR", `onespot:rl:${key}`],
    ["PEXPIRE", `onespot:rl:${key}`, windowMs, "NX"],
    ["PTTL", `onespot:rl:${key}`],
  ]);
  if (r) return { count: Number(r[0]), ttlMs: Math.max(0, Number(r[2])) };
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  // one statement, so parallel requests cannot all read the old number
  const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
    RETURNING "count", "resetAt"`;
  if (Math.random() < 0.01) await db.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  return { count: rows[0].count, ttlMs: Math.max(0, rows[0].resetAt.getTime() - now.getTime()) };
}

/** Counts this attempt and says whether it is over the limit. Call it BEFORE the work it protects. */
export async function hitLimit(key: string, max: number, windowMs: number): Promise<LimitResult> {
  const { count, ttlMs } = await increment(key, windowMs);
  return { limited: count > max, count, retryAfterSec: Math.max(1, Math.ceil(ttlMs / 1000)) };
}

export async function clearLimit(key: string): Promise<void> {
  if (await redis([["DEL", `onespot:rl:${key}`]])) return;
  await db.rateLimit.deleteMany({ where: { key } });
}

/** Records a hit and returns true when `scope` was used more than `max` times within `windowMs` by `id`. */
export async function overLimit(scope: string, id: string, max: number, windowMs: number): Promise<boolean> {
  return (await hitLimit(limitKey(scope, id), max, windowMs)).limited;
}
