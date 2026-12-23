"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Build Your Bike: the product ids picked per motorcycle, on this device. Prices and stock always come from the server. */
type BuildState = {
  /** product ids by garage bike id (`${motorcycleSlug}:${year}`) */
  plans: Record<string, string[]>;
  toggle: (bikeId: string, productId: string) => void;
  clear: (bikeId: string) => void;
};

const MAX_PLANS = 5;
const MAX_ITEMS = 40;

export const useBuild = create<BuildState>()(
  persist(
    (set) => ({
      plans: {},
      toggle: (bikeId, productId) =>
        set((s) => {
          const { [bikeId]: current = [], ...rest } = s.plans;
          const next = current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId].slice(0, MAX_ITEMS);
          // the plan just changed goes last; the oldest ones drop off
          const others = Object.entries(rest).slice(-(MAX_PLANS - 1));
          return { plans: Object.fromEntries(next.length ? [...others, [bikeId, next]] : others) };
        }),
      clear: (bikeId) => set((s) => ({ plans: Object.fromEntries(Object.entries(s.plans).filter(([id]) => id !== bikeId)) })),
    }),
    { name: "onespot-build", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
