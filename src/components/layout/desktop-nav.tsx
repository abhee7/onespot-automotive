"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ariaCurrent, navSection, type NavCategory, type NavSection } from "@/components/layout/nav-config";
import { BikePanel, PerformancePanel, ShopPanel } from "@/components/layout/nav-panels";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";

type MenuKey = Extract<NavSection, "shop" | "bike" | "performance">;

const ITEMS: { key: NavSection; label: string; href?: string; menu?: MenuKey }[] = [
  { key: "home", label: "Home", href: "/" },
  { key: "shop", label: "Shop", href: "/shop", menu: "shop" },
  { key: "bike", label: "Shop by Bike", href: "/shop-by-bike", menu: "bike" },
  { key: "brands", label: "Brands", href: "/brands" },
  // no page of its own: the whole item opens the menu
  { key: "performance", label: "Performance", menu: "performance" },
  { key: "modifications", label: "Modifications", href: "/modifications" },
  { key: "about", label: "About", href: "/about" },
];

const HOVER_OPEN_MS = 90; // long enough to cross an item on the way to an open panel
const HOVER_CLOSE_MS = 200;

const textCls =
  "relative inline-flex min-h-11 items-center whitespace-nowrap rounded-lg font-heading text-[0.9375rem] font-medium transition-colors after:absolute after:inset-x-0 after:bottom-1.5 after:h-0.5 after:origin-left after:bg-brand after:transition-transform after:duration-300 after:ease-out-expo";

type DesktopNavProps = {
  pathname: string;
  categories: NavCategory[];
  bikeBrands: BikeBrandDTO[];
  /** Tells the header that a panel is open, so it turns solid over the hero. */
  onOpenChange: (open: boolean) => void;
};

/**
 * Header navigation with full-width panels. Links stay links; a button next to them opens the panel (disclosure pattern):
 * Enter, Space or Arrow down opens it, Escape closes it and returns to the button, tabbing out closes it.
 * With a mouse the panel also opens on hover.
 */
export function DesktopNav({ pathname, categories, bikeBrands, onOpenChange }: DesktopNavProps) {
  const [panel, setPanel] = useState<{ key: MenuKey; animate: boolean } | null>(null);
  const open = panel?.key ?? null;
  const pinned = useRef(false); // opened by click or keyboard: moving the mouse away does not close it
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const triggers = useRef(new Map<MenuKey, HTMLButtonElement>());
  const root = useRef<HTMLElement>(null);
  const section = navSection(pathname);

  function change(next: MenuKey | null, pin = false) {
    clearTimeout(timer.current);
    pinned.current = next !== null && pin;
    // only the first panel fades in; moving on to another one swaps the contents at once
    setPanel((prev) => next && { key: next, animate: prev === null || (prev.key === next && prev.animate) });
    onOpenChange(next !== null);
  }
  function later(next: MenuKey | null, ms: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => change(next), ms);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const close = () => {
      clearTimeout(timer.current);
      pinned.current = false;
      setPanel(null);
      onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (root.current?.contains(document.activeElement)) triggers.current.get(open)?.focus();
      close();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, onOpenChange]);

  function openAndEnter(key: MenuKey) {
    change(key, true);
    requestAnimationFrame(() => document.getElementById(`menu-${key}`)?.querySelector<HTMLElement>("a")?.focus());
  }

  return (
    <nav ref={root} aria-label="Primary" className="hidden h-full xl:block">
      <ul className="flex h-full items-center gap-5 2xl:gap-7">
        {ITEMS.map(({ key, label, href, menu }) => {
          const active = section === key;
          const expanded = !!menu && open === menu;
          const lit = active || expanded;
          const itemCls = cn(textCls, lit ? "text-white after:scale-x-100" : "text-white/80 after:scale-x-0 hover:text-white hover:after:scale-x-100");
          const toggle = menu && {
            type: "button" as const,
            ref: (el: HTMLButtonElement | null) => {
              if (el) triggers.current.set(menu, el);
              else triggers.current.delete(menu);
            },
            "aria-expanded": expanded,
            "aria-controls": expanded ? `menu-${menu}` : undefined,
            // a panel already open through hover stays open on the first click
            onClick: () => change(expanded && pinned.current ? null : menu, true),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key !== "ArrowDown") return;
              e.preventDefault();
              openAndEnter(menu);
            },
          };
          const chevron = <ChevronDown className={cn("size-4 transition-transform duration-300", expanded && "rotate-180")} aria-hidden="true" />;
          return (
            <li
              key={key}
              className="flex h-full items-center"
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                if (menu) {
                  if (open === menu) clearTimeout(timer.current);
                  else later(menu, HOVER_OPEN_MS);
                } else if (open && !pinned.current) later(null, HOVER_OPEN_MS);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "mouse") return;
                clearTimeout(timer.current);
                if (open && !pinned.current) later(null, HOVER_CLOSE_MS);
              }}
              onBlur={(e) => {
                // null: focus left the window or went to something that cannot take focus
                if (expanded && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) change(null);
              }}
            >
              {href ? (
                <Link href={href} aria-current={ariaCurrent(pathname, href, active)} onClick={() => change(null)} className={itemCls}>
                  {label}
                </Link>
              ) : (
                <button {...toggle} aria-current={active ? "true" : undefined} className={cn(itemCls, "gap-1")}>
                  {label}
                  {chevron}
                </button>
              )}
              {href && menu && (
                <button
                  {...toggle}
                  aria-label={`${label} menu`}
                  className={cn(
                    "-mr-2 flex size-7 items-center justify-center rounded-full transition-colors hover:text-brand",
                    lit ? "text-white" : "text-white/80",
                  )}
                >
                  {chevron}
                </button>
              )}
              {expanded && (
                <div
                  id={`menu-${menu}`}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("a")) change(null);
                  }}
                  className={cn(
                    "absolute inset-x-0 top-full z-10 max-h-[calc(100dvh-7.5rem)] overflow-y-auto border-b border-line bg-ink-2 shadow-lift",
                    panel?.animate && "duration-200 animate-in fade-in slide-in-from-top-1",
                  )}
                >
                  <div className="container-x py-8">
                    {menu === "shop" && <ShopPanel categories={categories} />}
                    {menu === "bike" && <BikePanel brands={bikeBrands} />}
                    {menu === "performance" && <PerformancePanel categories={categories} />}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
