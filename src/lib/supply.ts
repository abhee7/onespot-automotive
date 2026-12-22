/**
 * Motorcycle-specific PowerTRONIC / FuelX listings can be ordered without stock (owner's choice, 2026-12-15): they are
 * supplied to order. `stock` is the product's total. With stock entered, a listing sells from that stock like any product.
 */
export function isSuppliedToOrder(p: { powertronicListing: { id: string } | null }, stock: number): boolean {
  return !!p.powertronicListing && stock <= 0;
}

export const SUPPLIED_TO_ORDER = "Supplied to order";