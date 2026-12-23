"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Heart, PackageSearch, Search, ShoppingBag, UserRound } from "lucide-react";
import { GarageMenu } from "@/components/bike/garage-menu";
import { Logo } from "@/components/brand/logo";
import { DesktopNav } from "@/components/layout/desktop-nav";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ACCOUNT_PATH, ORDER_PATH, type NavCategory } from "@/components/layout/nav-config";
import { SearchDialog } from "@/components/layout/search-dialog";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { cartCount, useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";

/**
 * Sits on the corner of its icon button, so it never moves the header when the saved counts load. Mount it after hydration:
 * the count it starts with appears as it is, and only later changes zoom in.
 */
function CountBadge({ n }: { n: number }) {
  const [first] = useState(n);
  const [changed, setChanged] = useState(false);
  if (!changed && n !== first) setChanged(true);
  if (n <= 0) return null;
  return (
    <span
      key={n}
      aria-hidden="true"
      className={cn(
        "absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 font-heading text-xs font-semibold leading-none tabular-nums text-ink",
        changed && "duration-200 ease-out-expo animate-in zoom-in-50 motion-reduce:animate-none",
      )}
    >
      {n > 9 ? "9+" : n}
    </span>
  );
}

const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

type SiteHeaderProps = {
  bikeBrands: BikeBrandDTO[];
  categories?: NavCategory[];
  /** Customer accounts are set up: show the way to them. */
  accounts?: boolean;
};

export function SiteHeader({ bikeBrands, categories = [], accounts = false }: SiteHeaderProps) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const cartQty = useCart((s) => cartCount(s.lines));
  const openCart = useCart((s) => s.open);
  const wishQty = useWishlist((s) => s.items.length);
  const cartN = hydrated ? cartQty : 0;
  const wishN = hydrated ? wishQty : 0;

  const overHero = pathname === "/";
  const solid = !overHero || scrolled || menuOpen;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full border-b transition-[border-color] duration-300",
        solid ? "border-line" : "border-transparent",
        overHero && "-mb-16 md:-mb-20",
      )}
    >
      {/* two layers that cross-fade over the hero: a gradient cannot be transitioned itself */}
      {overHero && (
        <div
          aria-hidden="true"
          className={cn("absolute inset-x-0 -bottom-px top-0 -z-10 bg-gradient-to-b from-black/70 to-transparent transition-opacity duration-300", solid && "opacity-0")}
        />
      )}
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-0 -z-10 backdrop-blur-md transition-[opacity,background-color] duration-300",
          menuOpen ? "bg-ink-2" : "bg-ink-2/90",
          !solid && "opacity-0",
        )}
      />
      {menuOpen && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-[calc(100dvh-5rem)] bg-black/60 duration-200 animate-in fade-in" />
      )}
      <div className="container-x flex h-16 items-center justify-between gap-3 md:h-20 xl:gap-6">
        <Logo size="md" priority className="max-sm:gap-2 max-sm:[&_img]:size-10" />

        {/* full navigation from xl (1280px); below that the menu button opens the full-height menu */}
        <DesktopNav pathname={pathname} categories={categories} bikeBrands={bikeBrands} onOpenChange={setMenuOpen} />

        <div className="-mr-2.5 flex items-center">
          <Button variant="ghost" size="icon-touch" aria-label="Search products (Ctrl K)" onClick={() => setSearchOpen(true)}>
            <Search />
          </Button>
          <GarageMenu brands={bikeBrands} />
          <Button asChild variant="ghost" size="lg" className="hidden px-3 font-heading text-white/90 md:inline-flex">
            <Link href={ORDER_PATH} aria-current={pathname === ORDER_PATH ? "page" : undefined}>
              <PackageSearch className="size-5" aria-hidden="true" />
              Your order
            </Link>
          </Button>
          {/* phones: in the menu, there is no room for a sixth button here */}
          {accounts && (
            <Button asChild variant="ghost" size="icon-touch" className="hidden md:inline-flex">
              <Link href={ACCOUNT_PATH} prefetch={false} aria-label="Your account" aria-current={pathname.startsWith(ACCOUNT_PATH) ? "page" : undefined}>
                <UserRound />
              </Link>
            </Button>
          )}
          <Button asChild variant="ghost" size="icon-touch" className="relative">
            <Link
              href="/wishlist"
              aria-label={wishN > 0 ? `Wishlist, ${items(wishN)}` : "Wishlist"}
              aria-current={pathname === "/wishlist" ? "page" : undefined}
            >
              <Heart />
              {hydrated && <CountBadge n={wishQty} />}
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon-touch"
            className="relative"
            onClick={openCart}
            aria-label={cartN > 0 ? `Open cart, ${items(cartN)}` : "Open cart"}
          >
            <ShoppingBag />
            {hydrated && <CountBadge n={cartQty} />}
          </Button>
          <MobileNav accounts={accounts} bikeBrands={bikeBrands} categories={categories} onSearch={() => setSearchOpen(true)} />
        </div>
      </div>
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}
