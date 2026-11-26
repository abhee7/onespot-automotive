import type { FitmentDTO } from "@/types";

export function currentYear() {
  return new Date().getFullYear();
}

export function yearsLabel(from: number, to: number | null): string {
  if (to == null) return `${from}–present`;
  return from === to ? String(from) : `${from}–${to}`;
}

/** True when the fitment list covers this exact motorcycle AND model year. */
export function findFit(fitment: FitmentDTO[], motorcycleSlug: string, year: number): FitmentDTO | null {
  return (
    fitment.find((f) => f.motorcycleSlug === motorcycleSlug && year >= f.yearFrom && year <= (f.yearTo ?? currentYear())) ?? null
  );
}

/** Newest listing year for a fitment row (used to link to the bike's listing page). */
export function newestYear(f: FitmentDTO): number {
  return f.yearTo ?? currentYear();
}

export function fitmentHref(f: FitmentDTO): string {
  return `/shop-by-bike/${f.brandSlug}/${f.modelSlug}/${newestYear(f)}`;
}
