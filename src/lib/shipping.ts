// Client- and server-safe shipping rule (single source of truth).
export type ShippingRule = { shippingFlatFee: number; freeShippingThreshold: number };

export function shippingFor(subtotal: number, s: ShippingRule): number {
  if (subtotal <= 0) return 0;
  return subtotal >= s.freeShippingThreshold ? 0 : s.shippingFlatFee;
}

/** How far a cart is from free shipping (progress in %). A threshold of 0 means every order ships free. */
export function freeShippingProgress(subtotal: number, freeShippingThreshold: number): { remaining: number; progress: number } {
  if (!(freeShippingThreshold > 0)) return { remaining: 0, progress: 100 };
  return {
    remaining: Math.max(0, freeShippingThreshold - subtotal),
    progress: Math.min(100, Math.max(0, (subtotal / freeShippingThreshold) * 100)),
  };
}
