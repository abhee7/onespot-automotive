"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * True only after the component has hydrated on the client. Use it to avoid
 * hydration mismatches when rendering values from localStorage-backed stores
 * (cart count, wishlist state).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
