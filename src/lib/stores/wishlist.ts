"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ProductCardDTO } from "@/types";

/** Wishlist stores a snapshot of the product card so the wishlist page renders without a fetch. */
type WishlistState = {
  items: ProductCardDTO[];
  toggle: (p: ProductCardDTO) => boolean; // returns true when added
  remove: (productId: string) => void;
  has: (productId: string) => boolean;
  clear: () => void;
};

export const useWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      items: [],
      toggle: (p) => {
        const exists = get().items.some((i) => i.id === p.id);
        set((s) => ({ items: exists ? s.items.filter((i) => i.id !== p.id) : [p, ...s.items] }));
        return !exists;
      },
      remove: (productId) => set((s) => ({ items: s.items.filter((i) => i.id !== productId) })),
      has: (productId) => get().items.some((i) => i.id === productId),
      clear: () => set({ items: [] }),
    }),
    { name: "onespot-wishlist", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
