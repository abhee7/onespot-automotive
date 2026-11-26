"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, Bike, ChevronDown, Menu } from "lucide-react";
import { GaragePanel } from "@/components/bike/garage-panel";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { NAV_LINKS } from "@/lib/site";
import { useHydrated } from "@/hooks/use-hydrated";
import { selectActiveBike, useGarage } from "@/lib/stores/garage";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";

export function MobileNav({ bikeBrands }: { bikeBrands: BikeBrandDTO[] }) {
  const [open, setOpen] = useState(false);
  const [garageOpen, setGarageOpen] = useState(false);
  const hydrated = useHydrated();
  const active = useGarage(selectActiveBike);
  const pathname = usePathname();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="xl:hidden" aria-label="Open menu">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="gap-0 border-line bg-ink p-0">
        <div className="border-b border-line p-5">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Site navigation</SheetDescription>
          <Logo asLink={false} />
        </div>
        <nav aria-label="Mobile" className="flex-1 overflow-y-auto p-5">
          <ul className="flex flex-col">
            {NAV_LINKS.map((l, i) => {
              const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
              return (
                <li key={l.href} className="border-b border-line">
                  <Link
                    href={l.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center justify-between py-4 font-heading text-2xl font-bold uppercase tracking-tight transition-colors",
                      active ? "text-brand" : "text-white hover:text-brand",
                    )}
                  >
                    <span className="flex items-baseline gap-3">
                      <span className="text-[11px] font-medium tracking-widest text-text-muted">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {l.label}
                    </span>
                    <ArrowUpRight className="size-5 opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-6 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setGarageOpen((v) => !v)}
              aria-expanded={garageOpen}
              aria-controls="mobile-garage"
              className="flex w-full items-center justify-between py-2 font-heading text-sm font-semibold uppercase tracking-[0.16em]"
            >
              <span className="flex items-center gap-2">
                <Bike className="size-5 text-brand" aria-hidden="true" />
                My garage
                {hydrated && active && <span className="font-normal normal-case tracking-normal text-text-muted">· {active.model}</span>}
              </span>
              <ChevronDown className={cn("size-4 transition-transform", garageOpen && "rotate-180")} aria-hidden="true" />
            </button>
            {garageOpen && (
              <div id="mobile-garage" className="pt-3">
                <GaragePanel brands={bikeBrands} onNavigate={() => setOpen(false)} />
              </div>
            )}
          </div>
        </nav>        <div className="border-t border-line p-5">
          <Button asChild variant="brand" size="lg" className="w-full">
            <Link href="/contact" onClick={() => setOpen(false)}>
              Plan your build
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
