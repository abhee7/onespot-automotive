import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchPrice, sensorCount, type PricedListing, type PriceListRow } from "@/lib/ecu/price-list";

const { rows } = JSON.parse(readFileSync("data/fuelx-2026-price-list.json", "utf8")) as { rows: PriceListRow[] };
const bike = (o: Partial<PricedListing>): PricedListing => ({ line: "FUELX_LITE", make: "KTM", model: "Duke 390", variant: null, years: [2020], storePrice: null, ...o });

describe("FuelX price list 2026", () => {
  it("holds every printed row with readable years", () => {
    expect(rows).toHaveLength(153);
    for (const r of rows) {
      expect(r.years.length).toBeGreaterThan(0);
      expect(r.years.every((y) => y >= 2012 && y <= 2026)).toBe(true);
      expect(r.mrpProPlus).toBeGreaterThan(r.mrpLite ?? 0);
    }
  });
  it("takes the price of the product, never the other one's", () => {
    expect(matchPrice(bike({}), rows)).toMatchObject({ kind: "match", price: 7490 });
    expect(matchPrice(bike({ line: "FUELX_PRO_PLUS" }), rows)).toMatchObject({ kind: "match", price: 13490 });
    expect(matchPrice(bike({ make: "Kawasaki", model: "Z800", years: [2015] }), rows)).toEqual({ kind: "none" }); // Lite is printed as "-"
  });
  it("gives no price to a motorcycle or year that is not printed", () => {
    expect(matchPrice(bike({ model: "Adventure 390 R", years: [2025] }), rows)).toEqual({ kind: "none" });
    expect(matchPrice(bike({ make: "Harley-Davidson", model: "X440", years: [2026] }), rows)).toEqual({ kind: "none" });
  });
  it("keeps sensor configurations apart", () => {
    const aerox = { make: "Yamaha", model: "Aerox 155", years: [2025] };
    expect(sensorCount("Euro 5+ · Dual O2")).toBe(2);
    expect(matchPrice(bike({ ...aerox, variant: "Dual O2" }), rows)).toMatchObject({ price: 7990, byStorePrice: false });
    expect(matchPrice(bike({ ...aerox, storePrice: 7490 }), rows)).toMatchObject({ price: 7490, byStorePrice: true });
    expect(matchPrice(bike({ ...aerox, storePrice: 1 }), rows)).toMatchObject({ kind: "unclear", prices: [7490, 7990] });
  });
});