import type { FitmentDTO } from "@/types";

export function currentYear() {
  return new Date().getFullYear();
}

export function yearsLabel(from: number, to: number | null): string {
  if (to == null) return `${from}–present`;
  return from === to ? String(from) : `${from}–${to}`;
}

export const YEARS_NOT_SPECIFIED = "Years not specified";

/**
 * Years of one fitment row; gaps are kept ("2016–2021, 2023"). A row that names no years says so, rather than showing
 * the motorcycle's whole production range as if every year had been confirmed.
 */
export function fitmentYearsLabel(f: Pick<FitmentDTO, "years" | "yearFrom" | "yearTo"> & { yearsSpecified?: boolean }): string {
  if (f.yearsSpecified === false) return YEARS_NOT_SPECIFIED;
  if (!f.years.length) return yearsLabel(f.yearFrom, f.yearTo);
  const runs: [number, number][] = [];
  for (const y of [...f.years].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1];
    if (last && y === last[1] + 1) last[1] = y;
    else runs.push([y, y]);
  }
  return runs.map(([a, b]) => yearsLabel(a, b)).join(", ");
}

/** True when the fitment list covers this exact motorcycle AND model year. */
export function findFit<T extends Pick<FitmentDTO, "motorcycleSlug" | "years" | "yearFrom" | "yearTo">>(fitment: T[], motorcycleSlug: string, year: number): T | null {
  return (
    fitment.find((f) => f.motorcycleSlug === motorcycleSlug && (f.years.length ? f.years.includes(year) : year >= f.yearFrom && year <= (f.yearTo ?? currentYear()))) ?? null
  );
}

/** Newest listing year for a fitment row (used to link to the bike's listing page). */
export function newestYear(f: FitmentDTO): number {
  return f.yearTo ?? currentYear();
}

export function fitmentHref(f: FitmentDTO): string {
  return `/shop-by-bike/${f.brandSlug}/${f.modelSlug}/${newestYear(f)}`;
}
