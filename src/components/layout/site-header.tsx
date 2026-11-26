"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Heart, Search, ShoppingBag } from "lucide-react";
import { GarageMenu } from "@/components/bike/garage-menu";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SearchDialog } from "@/components/layout/search-dialog";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { NAV_LINKS } from "@/lib/site";
import { cartCount, useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";

function CountBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-brand font-heading text-[10px] font-bold text-ink"
    >
      {n > 9 ? "9+" : n}
    </span>
  );
}

export function SiteHeader({ bikeBrands }: { bikeBrands: BikeBrandDTO[] }) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const cartQty = useCart((s) => cartCount(s.lines));
  const openCart = useCart((s) => s.open);
  const wishQty = useWishlist((s) => s.items.length);
  const cartN = hydrated ? cartQty : 0;
  const wishN = hydrated ? wishQty : 0;

  const overHero = pathname === "/";
  const solid = !overHero || scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full border-b transition-[background-color,border-color,backdrop-filter] duration-300",
        solid ? "border-line bg-ink/90 backdrop-blur-md" : "border-transparent bg-gradient-to-b from-black/60 to-transparent",
        overHero && "-mb-16 md:-mb-20",
      )}
    >
      <div className="container-x flex h-16 items-center justify-between gap-4 md:h-20">
        <div className="flex items-center gap-1">
          <MobileNav bikeBrands={bikeBrands} />
          <Logo size="md" priority />
        </div>

        {/* 9 links: full menu from xl (1280px); below that the menu button opens the drawer */}
        <nav aria-label="Primary" className="hidden xl:block">
          <ul className="flex items-center gap-5 2xl:gap-8">
            {NAV_LINKS.filter((l) => l.href !== "/").map((l) => {
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative whitespace-nowrap py-2 font-heading text-xs font-semibold uppercase tracking-[0.14em] transition-colors 2xl:tracking-[0.18em]",
                      "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:bg-brand after:transition-transform after:duration-300",
                      active ? "text-white after:scale-x-100" : "text-white/75 after:scale-x-0 hover:text-white hover:after:scale-x-100",
                    )}
                  >
                    {l.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-0.5">
          <GarageMenu brands={bikeBrands} />
          <Button variant="ghost" size="icon-lg" aria-label="Search products (Ctrl K)" onClick={() => setSearchOpen(true)}>
            <Search className="size-5" />
          </Button>
          <Button asChild variant="ghost" size="icon-lg" className="relative">
            <Link href="/wishlist" aria-label={wishN > 0 ? `Wishlist, ${wishN} items` : "Wishlist"}>
              <Heart className="size-5" />
              <CountBadge n={wishN} />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            className="relative"
            onClick={openCart}
            aria-label={cartN > 0 ? `Open cart, ${cartN} items` : "Open cart"}
          >
            <ShoppingBag className="size-5" />
            <CountBadge n={cartN} />
          </Button>
        </div>
      </div>
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}
