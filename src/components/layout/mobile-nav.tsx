"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Bike, ChevronDown, ChevronRight, Heart, Menu, PackageSearch, Search, UserRound, X } from "lucide-react";
import { GaragePanel } from "@/components/bike/garage-panel";
import { Logo } from "@/components/brand/logo";
import {
  ACCOUNT_PATH,
  ariaCurrent,
  BUILD_YOUR_BIKE_PATH,
  navSection,
  ORDER_PATH,
  performanceLinks,
  type NavCategory,
  type NavSection,
} from "@/components/layout/nav-config";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useHydrated } from "@/hooks/use-hydrated";
import { categoryImagePosition } from "@/lib/category-image";
import { imageUrl } from "@/lib/format";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { selectActiveBike, useGarage } from "@/lib/stores/garage";
import { useWishlist } from "@/lib/stores/wishlist";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";

type Item = { section: NavSection; label: string; href: string };

const BEFORE: Item[] = [
  { section: "home", label: "Home", href: "/" },
  { section: "shop", label: "Shop all products", href: "/shop" },
  { section: "bike", label: "Shop by bike", href: "/shop-by-bike" },
  { section: "brands", label: "Brands", href: "/brands" },
];
const AFTER: Item[] = [
  { section: "modifications", label: "Modifications", href: "/modifications" },
  { section: "about", label: "About", href: "/about" },
  { section: "contact", label: "Contact", href: "/contact" },
];

const rowCls = "flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left font-heading text-xl font-medium transition-colors";

/** A row that opens a block below it. */
function Expander({ label, note, icon, active, children }: { label: string; note?: string; icon?: React.ReactNode; active?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={cn(rowCls, active ? "text-brand" : "text-white hover:text-brand")}
      >
        <span className="flex min-w-0 items-center gap-3">
          {icon}
          <span>{label}</span>
          {note && <span className="truncate font-sans text-sm font-normal text-text-muted">{note}</span>}
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-text-muted transition-transform duration-300", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className="pb-5">
          {children}
        </div>
      )}
    </>
  );
}

type MobileNavProps = {
  bikeBrands: BikeBrandDTO[];
  categories?: NavCategory[];
  /** Opens the search dialog once the menu has closed. */
  onSearch?: () => void;
  accounts?: boolean;
};

/** Full-height menu for phones and tablets (below xl). */
export function MobileNav({ bikeBrands, categories = [], onSearch, accounts = false }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const searchNext = useRef(false);
  const hydrated = useHydrated();
  const activeBike = useGarage(selectActiveBike);
  const wishQty = useWishlist((s) => s.items.length);
  const pathname = usePathname();
  const section = navSection(pathname);
  const close = () => setOpen(false);

  const row = ({ section: key, label, href }: Item) => {
    const active = section === key;
    return (
      <li key={href} className="border-b border-line">
        <Link
          href={href}
          onClick={close}
          aria-current={ariaCurrent(pathname, href, active)}
          className={cn(rowCls, active ? "text-brand" : "text-white hover:text-brand")}
        >
          {label}
          <ChevronRight className="size-5 shrink-0 text-text-muted" aria-hidden="true" />
        </Link>
      </li>
    );
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-touch" className="xl:hidden" aria-label="Open menu">
          <Menu className="size-6" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 border-line bg-ink-2 p-0 text-base data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        onCloseAutoFocus={() => {
          if (!searchNext.current) return;
          // the menu button gets the focus first, so closing the search returns there
          searchNext.current = false;
          onSearch?.();
        }}
      >
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">Site navigation</SheetDescription>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line pl-5 pr-3 sm:pl-6">
          <Logo asLink={false} />
          <SheetClose asChild>
            <Button variant="ghost" size="icon-touch" aria-label="Close menu">
              <X className="size-6" />
            </Button>
          </SheetClose>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-5 sm:px-6">
          {onSearch && (
            <button
              type="button"
              onClick={() => {
                searchNext.current = true;
                close();
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-line-strong bg-surface px-4 text-text-muted transition-colors hover:border-brand hover:text-white"
            >
              <Search className="size-5 shrink-0" aria-hidden="true" />
              Search products
            </button>
          )}

          {categories.length > 0 && (
            <nav aria-label="Categories" className="mt-7">
              <div className="flex items-center justify-between">
                <p className="type-label text-text-muted">Categories</p>
                <Link
                  href="/categories"
                  onClick={close}
                  className="inline-flex min-h-11 items-center font-heading text-sm font-medium text-white underline-offset-4 hover:text-brand hover:underline"
                >
                  See all
                </Link>
              </div>
              <ul className="scrollbar-none -mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 pt-1 sm:-mx-6 sm:scroll-px-6 sm:px-6">
                {categories.map((c) => (
                  <li key={c.slug} className="shrink-0 snap-start">
                    <Link
                      href={`/categories/${c.slug}`}
                      onClick={close}
                      aria-current={pathname === `/categories/${c.slug}` ? "page" : undefined}
                      className="relative isolate flex h-36 w-32 flex-col justify-end overflow-hidden rounded-card border border-line bg-surface p-3 aria-[current=page]:border-brand"
                    >
                      {c.imageUrl && (
                        <Image src={imageUrl(c.imageUrl, 400)} alt="" fill sizes="128px" className={cn("-z-20 object-cover", categoryImagePosition(c.slug))} />
                      )}
                      <span aria-hidden="true" className="scrim-bottom absolute inset-0 -z-10" />
                      <span className="font-heading text-sm font-semibold leading-tight">{c.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <nav aria-label="Primary" className="mt-6">
            <ul className="border-t border-line">
              {BEFORE.map(row)}
              <li className="border-b border-line">
                <Expander label="Performance" active={section === "performance"}>
                  <ul className="space-y-1">
                    {[...performanceLinks(categories), { href: POWERTRONIC.pagePath, label: "PowerTRONIC guide and FAQs", text: "" }].map((l) => (
                      <li key={l.href}>
                        <Link
                          href={l.href}
                          onClick={close}
                          aria-current={pathname === l.href ? "page" : undefined}
                          className="flex min-h-12 flex-col justify-center rounded-lg bg-surface px-4 py-3 transition-colors hover:bg-surface-2 aria-[current=page]:text-brand"
                        >
                          <span className="font-heading text-base font-medium">{l.label}</span>
                          {l.text && <span className="mt-0.5 text-sm leading-snug text-text-muted">{l.text}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Expander>
              </li>
              {AFTER.map(row)}
            </ul>
          </nav>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Link
              href={ORDER_PATH}
              onClick={close}
              className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-4 font-heading text-[0.9375rem] font-medium transition-colors hover:border-brand"
            >
              <PackageSearch className="size-5 shrink-0 text-brand" aria-hidden="true" />
              Your order
            </Link>
            <Link
              href="/wishlist"
              onClick={close}
              className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-4 font-heading text-[0.9375rem] font-medium transition-colors hover:border-brand"
            >
              <Heart className="size-5 shrink-0 text-brand" aria-hidden="true" />
              <span>
                Wishlist
                {hydrated && wishQty > 0 && <span className="tabular-nums text-text-muted"> ({wishQty})</span>}
              </span>
            </Link>
            {accounts && (
              <Link
                href={ACCOUNT_PATH}
                prefetch={false}
                onClick={close}
                className="col-span-2 flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-4 font-heading text-[0.9375rem] font-medium transition-colors hover:border-brand"
              >
                <UserRound className="size-5 shrink-0 text-brand" aria-hidden="true" />
                Your account
              </Link>
            )}
          </div>

          <div className="mt-3 rounded-card border border-line bg-surface px-4">
            <Expander
              label="My garage"
              note={hydrated && activeBike ? activeBike.model : undefined}
              icon={<Bike className="size-5 shrink-0 text-brand" aria-hidden="true" />}
            >
              <GaragePanel brands={bikeBrands} onNavigate={close} />
            </Expander>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-line bg-ink-2 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <Button asChild variant="brand" size="lg">
            <Link href={BUILD_YOUR_BIKE_PATH} onClick={close}>
              Build your bike
            </Link>
          </Button>
          <Button asChild variant="outline-light" size="lg">
            <Link href="/contact" onClick={close}>
              Ask Onespot
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
