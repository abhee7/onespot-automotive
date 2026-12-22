import "server-only";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { headers } from "next/headers";

export type RequestMeta = { ip: string; userAgent: string | null; requestId: string };

/**
 * The visitor's address. Forwarding headers can be typed by anyone, so they are only believed on Vercel, which overwrites
 * them, or when TRUST_PROXY=true says a proxy we control does the same.
 */
export function ipFrom(get: (name: string) => string | null | undefined): string {
  const first = (v: string | null | undefined) => v?.split(",")[0]?.trim() || null;
  if (process.env.VERCEL) return first(get("x-vercel-forwarded-for")) ?? first(get("x-real-ip")) ?? first(get("x-forwarded-for")) ?? "unknown";
  if (process.env.TRUST_PROXY === "true") return first(get("x-real-ip")) ?? first(get("x-forwarded-for")) ?? "unknown";
  return "local";
}

/** Address, browser and a correlation id that is the same for everything one request does. */
export const requestMeta = cache(async (): Promise<RequestMeta> => {
  const h = await headers();
  const get = (name: string) => h.get(name);
  return {
    ip: ipFrom(get).slice(0, 64),
    userAgent: get("user-agent")?.slice(0, 300) ?? null,
    // set by src/proxy.ts for every page and admin request, replacing whatever the visitor sent
    requestId: get("x-request-id")?.match(/^[0-9a-f-]{36}$/)?.[0] ?? randomUUID(),
  };
});
