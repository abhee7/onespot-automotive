"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { ADMIN_THEME_COOKIE, type AdminMode } from "./admin-theme-config";

/**
 * Admin theme (NextKit-style light / dark). The mode is SSR'd from the `admin-theme` cookie so
 * there is no flash, and mirrored onto <body> so portalled UI (dialogs, dropdowns, selects,
 * sheets, toasts) picks up the same palette as the page.
 */
const Ctx = createContext<{ mode: AdminMode; toggle: () => void } | null>(null);

export function useAdminTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAdminTheme must be used inside <AdminThemeRoot>");
  return v;
}

const modeClasses = (mode: AdminMode) => ["admin-theme", mode === "dark" ? "admin-dark" : "light"];

export function AdminThemeRoot({
  initialMode,
  fontClass,
  children,
}: {
  initialMode: AdminMode;
  fontClass: string;
  children: React.ReactNode;
}) {
  const [mode, setMode] = useState<AdminMode>(initialMode);

  useEffect(() => {
    const cls = [...modeClasses(mode), fontClass];
    document.body.classList.add(...cls);
    return () => document.body.classList.remove(...cls);
  }, [mode, fontClass]);

  const toggle = useCallback(() => {
    setMode((m) => {
      const next = m === "dark" ? "light" : "dark";
      document.cookie = `${ADMIN_THEME_COOKIE}=${next}; path=/admin; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  const value = useMemo(() => ({ mode, toggle }), [mode, toggle]);

  return (
    <Ctx.Provider value={value}>
      <div className={cn(modeClasses(mode), fontClass, "min-h-screen")}>{children}</div>
    </Ctx.Provider>
  );
}
