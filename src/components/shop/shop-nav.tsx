"use client";

import { createContext, useCallback, useContext, useMemo, useOptimistic, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { EMPTY_STATE, hrefFor, parseUrlState, type UrlState } from "./shop-query";

type ShopNav = {
  state: UrlState;
  pending: boolean;
  /** Increments whenever text inputs must be reset (clear all / chip removal). */
  resetToken: number;
  basePath: string;
  navigate: (patch: Partial<UrlState>) => void;
  clearAll: () => void;
};

/** Number of filters in use, for the badge on the mobile filter button. */
export function activeFilterCount(state: UrlState, ignoreBike = false): number {
  return (
    state.category.length +
    state.brand.length +
    [state.q, state.min, state.max, state.availability, ignoreBike ? undefined : state.bike].filter((v) => v != null).length
  );
}

const Ctx = createContext<ShopNav | null>(null);

export function useShopNav(): ShopNav {
  const v = useContext(Ctx);
  if (!v) throw new Error("useShopNav must be used inside ShopNavProvider");
  return v;
}

type Props = {
  basePath: string;
  /** Filters locked by the route itself (e.g. category pages). */
  lockCategory?: string;
  children: React.ReactNode;
};

/** URL-driven filter state with optimistic updates and a pending flag. */
export function ShopNavProvider({ basePath, lockCategory, children }: Props) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [resetToken, setResetToken] = useState(0);

  const urlState = useMemo(() => {
    const s = parseUrlState(Object.fromEntries(sp.entries()));
    return lockCategory ? { ...s, category: [] } : s;
  }, [sp, lockCategory]);
  const [state, setOptimistic] = useOptimistic(urlState);

  const go = useCallback(
    (next: UrlState) => {
      startTransition(() => {
        setOptimistic(next);
        router.push(hrefFor(basePath, next), { scroll: false });
      });
    },
    [basePath, router, setOptimistic],
  );

  const navigate = useCallback(
    (patch: Partial<UrlState>) => {
      const next: UrlState = { ...state, ...patch };
      if (!("page" in patch)) next.page = undefined;
      if ("q" in patch && !patch.q) setResetToken((t) => t + 1);
      if (("min" in patch && patch.min == null) || ("max" in patch && patch.max == null)) setResetToken((t) => t + 1);
      go(next);
    },
    [state, go],
  );

  const clearAll = useCallback(() => {
    setResetToken((t) => t + 1);
    go({ ...EMPTY_STATE, sort: state.sort });
  }, [go, state.sort]);

  const value = useMemo(
    () => ({ state, pending, resetToken, basePath, navigate, clearAll }),
    [state, pending, resetToken, basePath, navigate, clearAll],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Dims server-rendered results while a navigation is pending. */
export function PendingFade({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useShopNav();
  return (
    <div
      aria-busy={pending}
      className={cn("transition-opacity duration-200", pending && "pointer-events-none opacity-50", className)}
    >
      {children}
    </div>
  );
}

export function PendingBar() {
  const { pending } = useShopNav();
  return (
    <div aria-hidden="true" className="h-0.5 w-full overflow-hidden">
      {pending && <div className="h-full w-full animate-pulse bg-brand" />}
    </div>
  );
}
