// Client- and server-safe shipping rule (single source of truth).
export type ShippingRule = { shippingFlatFee: number; freeShippingThreshold: number };

export function shippingFor(subtotal: number, s: ShippingRule): number {
  if (subtotal <= 0) return 0;
  return subtotal >= s.freeShippingThreshold ? 0 : s.shippingFlatFee;
}
