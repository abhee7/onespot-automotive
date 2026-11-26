"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * MY GARAGE — the rider's saved motorcycles.
 *
 * Demo: persisted to localStorage. The shape intentionally mirrors a future
 * `GarageBike { userId, motorcycleId, year }` table so it can be synced to a
 * customer account later without changing the UI (swap the storage adapter).
 */
export type GarageBike = {
  /** `${motorcycleSlug}:${year}` — stable identity */
  id: string;
  motorcycleSlug: string; // global Motorcycle.slug
  brandName: string;
  brandSlug: string;
  model: string;
  modelSlug: string;
  year: number;
  imageUrl: string | null;
  savedAt: string; // ISO
};

export type GarageBikeInput = Omit<GarageBike, "id" | "savedAt">;

type GarageState = {
  bikes: GarageBike[];
  activeId: string | null;
  /** Save (or re-select) a bike and make it the active one. */
  save: (bike: GarageBikeInput) => GarageBike;
  setActive: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
};

const MAX_BIKES = 5;

export const garageBikeId = (motorcycleSlug: string, year: number) => `${motorcycleSlug}:${year}`;

/** Canonical listing URL for a garage bike. */
export const bikeHref = (b: Pick<GarageBike, "brandSlug" | "modelSlug" | "year">) =>
  `/shop-by-bike/${b.brandSlug}/${b.modelSlug}/${b.year}`;

export const useGarage = create<GarageState>()(
  persist(
    (set, get) => ({
      bikes: [],
      activeId: null,
      save: (input) => {
        const id = garageBikeId(input.motorcycleSlug, input.year);
        const existing = get().bikes.find((b) => b.id === id);
        const bike: GarageBike = existing ?? { ...input, id, savedAt: new Date().toISOString() };
        set((s) => ({
          bikes: existing ? s.bikes : [bike, ...s.bikes].slice(0, MAX_BIKES),
          activeId: id,
        }));
        return bike;
      },
      setActive: (id) => {
        if (get().bikes.some((b) => b.id === id)) set({ activeId: id });
      },
      remove: (id) =>
        set((s) => {
          const bikes = s.bikes.filter((b) => b.id !== id);
          return { bikes, activeId: s.activeId === id ? (bikes[0]?.id ?? null) : s.activeId };
        }),
      clear: () => set({ bikes: [], activeId: null }),
    }),
    { name: "onespot-garage", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);

/** Selector: the active garage bike (or null). */
export const selectActiveBike = (s: GarageState): GarageBike | null =>
  s.bikes.find((b) => b.id === s.activeId) ?? null;
