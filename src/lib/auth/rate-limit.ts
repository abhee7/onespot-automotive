import "server-only";

// Simple in-memory limiter: 5 failed attempts per 10 minutes per key (email + IP).
// Demo-grade (single instance). Use Redis/Upstash for multi-instance production.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const g = globalThis as unknown as { __loginAttempts?: Map<string, number[]> };
const attempts = (g.__loginAttempts ??= new Map<string, number[]>());

function recent(key: string): number[] {
  const now = Date.now();
  const list = (attempts.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) attempts.set(key, list);
  else attempts.delete(key);
  return list;
}

export function isRateLimited(key: string): { limited: boolean; retryAfterMin: number } {
  const list = recent(key);
  if (list.length >= MAX_ATTEMPTS) {
    const wait = WINDOW_MS - (Date.now() - list[0]);
    return { limited: true, retryAfterMin: Math.max(1, Math.ceil(wait / 60000)) };
  }
  return { limited: false, retryAfterMin: 0 };
}

export function recordFailure(key: string): void {
  const list = recent(key);
  list.push(Date.now());
  attempts.set(key, list);
}

export function clearFailures(key: string): void {
  attempts.delete(key);
}
