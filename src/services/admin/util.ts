import "server-only";

export const PAGE_SIZE = 20;

export type SearchParams = Record<string, string | string[] | undefined>;

export function first(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() !== "" ? s.trim().slice(0, 200) : undefined;
}

export function pageParam(v: string | string[] | undefined): number {
  const n = Number.parseInt(first(v) ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10000) : 1;
}

export function pageMeta(total: number, page: number, perPage = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(page, pageCount);
  return { page: current, pageCount, skip: (current - 1) * perPage, take: perPage, total };
}

export function daysAgo(n: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}
