"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CartLine, ProductCardDTO } from "@/types";

type AddInput = Pick<ProductCardDTO, "id" | "slug" | "name" | "sku" | "price" | "compareAtPrice" | "stock"> & {
  image: string | null;
  variantId?: string | null;
  variantTitle?: string | null;
  toOrder?: boolean;
};

type CartState = {
  lines: CartLine[];
  isOpen: boolean;
  /** Adds (or increments) a product line, keyed by product + variant. Returns the resulting quantity (capped at stock, unless supplied to order). */
  add: (p: AddInput, quantity?: number) => number;
  /** `key` is `lineKey(line)`. */
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
  setOpen: (open: boolean) => void;
};

export const MAX_PER_LINE = 10;

/** How many of a line can be bought: its stock, or the per-order limit when it is supplied to order. */
export function lineLimit(p: { stock: number; toOrder?: boolean }): number {
  return p.toOrder ? MAX_PER_LINE : Math.max(0, Math.min(p.stock, MAX_PER_LINE));
}

/** Cart lines are unique per product + variant. */
export function lineKey(l: { productId: string; variantId?: string | null }): string {
  return l.variantId ? `${l.productId}::${l.variantId}` : l.productId;
}

/** Hides Shopify-style placeholder titles ("Default Title"). */
export function variantLabel(title: string | null | undefined): string | null {
  const t = title?.trim();
  return t && !/^default title$/i.test(t) ? t : null;
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      isOpen: false,
      add: (p, quantity = 1) => {
        const max = lineLimit(p);
        if (max === 0) return 0;
        const variantId = p.variantId ?? null;
        const key = lineKey({ productId: p.id, variantId });
        const existing = get().lines.find((l) => lineKey(l) === key);
        const nextQty = Math.min((existing?.quantity ?? 0) + quantity, max);
        set((s) => ({
          lines: existing
            ? s.lines.map((l) =>
                lineKey(l) === key
                  ? { ...l, quantity: nextQty, price: p.price, compareAtPrice: p.compareAtPrice, maxQuantity: max, toOrder: p.toOrder === true }
                  : l,
              )
            : [
                ...s.lines,
                {
                  productId: p.id,
                  variantId,
                  variantTitle: variantLabel(p.variantTitle),
                  slug: p.slug,
                  name: p.name,
                  sku: p.sku,
                  price: p.price,
                  compareAtPrice: p.compareAtPrice,
                  image: p.image,
                  quantity: nextQty,
                  maxQuantity: max,
                  toOrder: p.toOrder === true,
                },
              ],
        }));
        return nextQty;
      },
      setQuantity: (key, quantity) =>
        set((s) => ({
          lines: s.lines
            .map((l) => (lineKey(l) === key ? { ...l, quantity: Math.max(0, Math.min(quantity, l.maxQuantity)) } : l))
            .filter((l) => l.quantity > 0),
        })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((l) => lineKey(l) !== key) })),
      clear: () => set({ lines: [] }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
      setOpen: (isOpen) => set({ isOpen }),
    }),
    {
      name: "onespot-cart",
      // v2: lines carry variantId / variantTitle. Older lines are kept as product-level lines.
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines }),
      migrate: (persisted) => {
        const lines = (persisted as { lines?: CartLine[] } | null)?.lines;
        return {
          lines: Array.isArray(lines)
            ? lines.map((l) => ({ ...l, variantId: l.variantId ?? null, variantTitle: l.variantTitle ?? null }))
            : [],
        };
      },
    },
  ),
);

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.price * l.quantity, 0);
}
