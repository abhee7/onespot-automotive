// Evidence rules for performance fitments. Pure and shared by importers, admin forms and tests.
// A calibration map shows that a tune file exists. It does not prove that a kit is sold for, or fits, a motorcycle.
import type { ProductLine } from "./families";

export const EVIDENCE_KINDS = ["INSTALLATION_MANUAL", "PRODUCT_PAGE", "CALIBRATION_MAP", "MANUFACTURER_CONFIRMATION", "OWNER_PDF", "UNVERIFIED"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const EVIDENCE_LABEL: Record<EvidenceKind, string> = {
  INSTALLATION_MANUAL: "Official installation manual",
  PRODUCT_PAGE: "Official product page",
  CALIBRATION_MAP: "Official calibration map",
  MANUFACTURER_CONFIRMATION: "Manufacturer confirmation",
  OWNER_PDF: "Owner-supplied price list",
  UNVERIFIED: "Unverified",
};

/** Kinds that can support "officially verified" compatibility. */
const PROVES_COMPATIBILITY: readonly EvidenceKind[] = ["PRODUCT_PAGE", "INSTALLATION_MANUAL", "MANUFACTURER_CONFIRMATION"];

export const OFFICIAL_HOSTS = ["powertronicecu.com", "racedynamics.com"] as const;

/** https link to a specific page or file on an official host. Homepages, credentials and custom ports are refused. */
export function isOfficialPage(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    return u.protocol === "https:" && !u.username && !u.password && !u.port && OFFICIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) && u.pathname.replace(/\/+$/, "") !== "";
  } catch {
    return false;
  }
}

/** Which product line an official store product page belongs to; null when the address does not say. */
export function productPageLine(url: string): "POWERTRONIC" | "FUELX" | null {
  const m = /\/product\/([^/?#]+)/i.exec(url);
  if (!m) return null;
  const slug = m[1].toLowerCase();
  return slug.startsWith("fuelx") ? "FUELX" : slug.startsWith("powertronic") ? "POWERTRONIC" : null;
}

/** Classifies an official link by its address only. Anything unclear is UNVERIFIED, never a stronger kind. */
export function classifyOfficialUrl(url: string | null | undefined): EvidenceKind {
  if (!url || !isOfficialPage(url)) return "UNVERIFIED";
  const path = decodeURIComponent(new URL(url).pathname).toLowerCase();
  if (/\/product\/[^/]+/.test(path)) return "PRODUCT_PAGE";
  if (/\.cdat$|maps?\b/.test(path)) return "CALIBRATION_MAP";
  if (/manual|\.pdf$/.test(path)) return "INSTALLATION_MANUAL";
  return "UNVERIFIED";
}

export type EvidenceInput = { kind: EvidenceKind; url?: string | null; generation?: string | null };

/** A manufacturer confirmation may have no link (an email); every other kind needs a specific official page for the right line. */
export function supportsLine(e: EvidenceInput, line: ProductLine): boolean {
  if (!PROVES_COMPATIBILITY.includes(e.kind)) return false;
  if (e.kind === "MANUFACTURER_CONFIRMATION") return true;
  if (!isOfficialPage(e.url)) return false;
  const page = productPageLine(e.url as string);
  if (e.kind === "PRODUCT_PAGE") return page === (line === "POWERTRONIC" ? "POWERTRONIC" : "FUELX");
  return page === null || page === (line === "POWERTRONIC" ? "POWERTRONIC" : "FUELX");
}

export function provesCompatibility(evidence: readonly EvidenceInput[], line: ProductLine): boolean {
  return evidence.some((e) => supportsLine(e, line));
}

/** Generations with real proof. A map alone never proves one, and one generation never implies the other. */
export function provenGenerations(evidence: readonly EvidenceInput[]): { V3: boolean; V4: boolean } {
  const has = (g: "V3" | "V4") => evidence.some((e) => e.generation === g && supportsLine(e, "POWERTRONIC"));
  return { V3: has("V3"), V4: has("V4") };
}