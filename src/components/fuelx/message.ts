import type { FuelxEntry } from "@/lib/ecu/compat";

/** WhatsApp enquiry for one FuelX listing, or for a motorcycle when no listing was chosen. */
export function fuelxMessage(o: { product: string; bike: string; configuration?: string | null; years?: string | null; year?: number | null }): string {
  return [
    `Hi Onespot Automotive, I'd like to enquire about the Race Dynamics ${o.product}.`,
    "",
    `Bike: ${o.bike}`,
    o.configuration ? `Configuration: ${o.configuration}` : null,
    o.years ? `Listed years: ${o.years}` : null,
    `My model year: ${o.year ?? "Not sure"}`,
    "",
    "Could you confirm compatibility, price and installation?",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

export const entryMessage = (e: FuelxEntry, year: number | null = null) =>
  fuelxMessage({ product: e.listing.name, bike: `${e.maker.name} ${e.model}`, configuration: e.configuration, years: e.yearLabel, year });