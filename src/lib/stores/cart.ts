"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CartLine, ProductCardDTO } from "@/types";

type AddInput = Pick<ProductCardDTO, "id" | "slug" | "name" | "sku" | "price" | "compareAtPrice" | "stock"> & {
  image: string | null;
};

type CartState = {
  lines: CartLine[];
  isOpen: boolean;
  /** Adds (or increments) a product. Returns the resulting quantity (capped at stock). */
  add: (p: AddInput, quantity?: number) => number;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
  setOpen: (open: boolean) => void;
};

const MAX_PER_LINE = 10;

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      isOpen: false,
      add: (p, quantity = 1) => {
        const max = Math.max(0, Math.min(p.stock, MAX_PER_LINE));
        if (max === 0) return 0;
        const existing = get().lines.find((l) => l.productId === p.id);
        const nextQty = Math.min((existing?.quantity ?? 0) + quantity, max);
        set((s) => ({
          lines: existing
            ? s.lines.map((l) =>
                l.productId === p.id ? { ...l, quantity: nextQty, price: p.price, maxQuantity: max } : l,
              )
            : [
                ...s.lines,
                {
                  productId: p.id,
                  slug: p.slug,
                  name: p.name,
                  sku: p.sku,
                  price: p.price,
                  compareAtPrice: p.compareAtPrice,
                  image: p.image,
                  quantity: nextQty,
                  maxQuantity: max,
                },
              ],
        }));
        return nextQty;
      },
      setQuantity: (productId, quantity) =>
        set((s) => ({
          lines: s.lines
            .map((l) =>
              l.productId === productId ? { ...l, quantity: Math.max(0, Math.min(quantity, l.maxQuantity)) } : l,
            )
            .filter((l) => l.quantity > 0),
        })),
      remove: (productId) => set((s) => ({ lines: s.lines.filter((l) => l.productId !== productId) })),
      clear: () => set({ lines: [] }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
      setOpen: (isOpen) => set({ isOpen }),
    }),
    {
      name: "onespot-cart",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines }),
    },
  ),
);

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.price * l.quantity, 0);
}
