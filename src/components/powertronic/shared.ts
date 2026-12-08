import { create } from "zustand";
import type { CustomerTone } from "@/lib/powertronic/constants";

// Client-safe helpers shared by the PowerTRONIC selector, list page and enquiry form.

export const SELECTOR_ID = "selector";
export const ENQUIRY_ID = "installation";
export const ENQUIRY_NAME_FIELD_ID = "pt-enquiry-name";
export const UNKNOWN_YEAR = "unknown";

/** Status pill classes per customer tone. */
export const TONE_CLASS: Record<CustomerTone, string> = {
  verified: "border-success/40 bg-success/10 text-success",
  pending: "border-warning/40 bg-warning/10 text-warning",
  unavailable: "border-line bg-surface-2 text-text-muted",
};

/** Deep link into the selector on /powertronic. */
export function selectorHref(make: string, model: string, year?: number | string | null): string {
  const p = new URLSearchParams({ make, model });
  if (year !== undefined && year !== null && year !== "") p.set("year", String(year));
  return `/powertronic?${p.toString()}#${SELECTOR_ID}`;
}

/** "KTM Duke 390 (2017–2019) — 2018" */
export function bikeLabel(opts: { maker: string; model: string; yearLabel: string; yearsSpecified: boolean; year: number | null }): string {
  const generation = opts.yearsSpecified ? ` (${opts.yearLabel})` : "";
  const year = opts.year ? ` — ${opts.year}` : " — year not sure";
  return `${opts.maker} ${opts.model}${generation}${year}`;
}

export function powertronicWhatsAppMessage(opts: { productName: string; maker: string; model: string; year: number | null; generation: string | null }): string {
  return [
    `Hi Onespot Automotive, I'd like to enquire about the Race Dynamics ${opts.productName} for my motorcycle.`,
    "",
    `Bike: ${opts.maker} ${opts.model}`,
    `Year: ${opts.year ?? "Not sure"}`,
    opts.generation ? `PowerTRONIC listing: ${opts.generation}` : null,
    "",
    "Could you confirm compatibility, price and installation?",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/** WhatsApp enquiry for one motorcycle-specific listing (used where the listing has no public product page). */
export function listingWhatsAppMessage(opts: {
  listingName: string;
  maker: string;
  model: string;
  yearLabel: string;
  yearsSpecified: boolean;
  year?: number | null;
  generation: string | null;
}): string {
  return [
    `Hi Onespot Automotive, I'd like to enquire about the Race Dynamics ${opts.listingName}.`,
    "",
    `Bike: ${opts.maker} ${opts.model}`,
    opts.yearsSpecified ? `Listed years: ${opts.yearLabel}` : null,
    `My model year: ${opts.year ?? "Not sure"}`,
    opts.generation ? `ECU: ${opts.generation}` : null,
    "",
    "Could you confirm compatibility, price and installation?",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/** Installation enquiry on /powertronic with the motorcycle pre-filled. */
export function installationEnquiryHref(bike: string): string {
  const p = new URLSearchParams({ bike: bike.slice(0, 120) });
  return `/powertronic?${p.toString()}#${ENQUIRY_ID}`;
}

/** Generation pill classes: verified generations stand out; "To be confirmed" stays neutral. */
export const GENERATION_CLASS = {
  verified: "border-brand/50 bg-brand/10 text-brand",
  pending: "border-line bg-surface-2 text-text-muted",
} as const;

/** Hands a selected bike from the selector to the installation enquiry form. */
type PrefillState = { bike: string; nonce: number; prefill: (bike: string) => void };
export const usePowertronicPrefill = create<PrefillState>()((set) => ({
  bike: "",
  nonce: 0,
  prefill: (bike) => set((s) => ({ bike, nonce: s.nonce + 1 })),
}));

/** Scroll to the enquiry form and focus its first field. */
export function goToEnquiryForm() {
  const section = document.getElementById(ENQUIRY_ID);
  if (!section) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  section.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  window.setTimeout(() => document.getElementById(ENQUIRY_NAME_FIELD_ID)?.focus({ preventScroll: true }), reduce ? 0 : 450);
}
