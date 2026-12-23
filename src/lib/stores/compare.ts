"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { MAX_COMPARE } from "@/components/compare/compare-query";

/** Just enough to draw the compare bar. The comparison itself is loaded fresh on the server from the slugs. */
export type CompareItem = { id: string; slug: string; name: string; image: string | null };

type CompareState = {
  items: CompareItem[];
  /** Adds or removes a product. "full" means nothing changed because the limit is reached. */
  toggle: (p: CompareItem) => "added" | "removed" | "full";
  /** By slug, because the comparison page only knows the slugs in its URL. */
  remove: (slug: string) => void;
  clear: () => void;
};

export const useCompare = create<CompareState>()(
  persist(
    (set, get) => ({
      items: [],
      toggle: (p) => {
        const { items } = get();
        if (items.some((i) => i.id === p.id)) {
          set({ items: items.filter((i) => i.id !== p.id) });
          return "removed";
        }
        if (items.length >= MAX_COMPARE) return "full";
        set({ items: [...items, { id: p.id, slug: p.slug, name: p.name, image: p.image }] });
        return "added";
      },
      remove: (slug) => set((s) => ({ items: s.items.filter((i) => i.slug !== slug) })),
      clear: () => set({ items: [] }),
    }),
    { name: "onespot-compare", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
