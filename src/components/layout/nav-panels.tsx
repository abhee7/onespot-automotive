"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Bike, Wrench } from "lucide-react";
import { BUILD_YOUR_BIKE_PATH, performanceLinks, type NavCategory } from "@/components/layout/nav-config";
import { ArrowLink } from "@/components/shared/arrow-link";
import { chipClass } from "@/components/shared/chip";
import { categoryImagePosition } from "@/lib/category-image";
import { imageUrl } from "@/lib/format";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO } from "@/types";

const SHOP_PHOTO = "https://images.unsplash.com/photo-1589635076932-d3e65ddbb7f6";
const PERFORMANCE_PHOTO = "https://images.unsplash.com/photo-1632677017141-7ea71b0a1a24";

const heading = "type-label text-text-muted";
const products = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;

/** Photo link on the right of a panel. */
function PhotoLink({ src, href, title, text, className }: { src: string; href: string; title: string; text: string; className?: string }) {
  return (
    <Link href={href} className="group relative isolate flex min-h-64 flex-col justify-end overflow-hidden rounded-card border border-line p-5">
      <Image
        src={imageUrl(src, 800)}
        alt=""
        fill
        sizes="320px"
        className={cn("-z-20 object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]", className)}
      />
      <span aria-hidden="true" className="scrim-bottom absolute inset-0 -z-10" />
      <span className="type-h4 flex items-center justify-between gap-3">
        {title}
        <ArrowRight className="size-5 shrink-0 text-brand transition-transform duration-300 ease-out-expo group-hover:translate-x-1" aria-hidden="true" />
      </span>
      <span className="type-small mt-1 text-white/80">{text}</span>
    </Link>
  );
}

/** Shop mega menu: every main category from the database, with its subcategories. */
export function ShopPanel({ categories }: { categories: NavCategory[] }) {
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <div className="flex items-center justify-between gap-6 border-b border-line pb-2">
          <p className={heading}>Shop by category</p>
          <ArrowLink href="/categories">All categories</ArrowLink>
        </div>
        <ul className="mt-4 grid grid-cols-3 gap-x-6 gap-y-1">
          {categories.map((c) => (
            <li key={c.slug}>
              <Link href={`/categories/${c.slug}`} className="group flex items-center gap-4 rounded-lg p-2 transition-colors hover:bg-surface-2">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-surface">
                  {c.imageUrl && (
                    <Image src={imageUrl(c.imageUrl, 200)} alt="" fill sizes="56px" className={cn("object-cover", categoryImagePosition(c.slug))} />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-heading text-[0.9375rem] font-medium leading-snug transition-colors group-hover:text-brand">{c.name}</span>
                  {c.productCount > 0 ? (
                    <span className="block text-[0.8125rem] tabular-nums text-text-muted">{products(c.productCount)}</span>
                  ) : (
                    c.tagline && <span className="line-clamp-2 text-[0.8125rem] leading-snug text-text-muted">{c.tagline}</span>
                  )}
                </span>
              </Link>
              {c.children.length > 0 && (
                <ul className="ml-[5.125rem] pb-1">
                  {c.children.map((s) => (
                    <li key={s.slug}>
                      <Link
                        href={`/categories/${s.slug}`}
                        className="inline-flex min-h-8 items-center text-sm text-white/80 underline-offset-4 transition-colors hover:text-brand hover:underline"
                      >
                        {s.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
      <PhotoLink src={SHOP_PHOTO} href="/shop" title="All products" text="Search, filter and sort the full catalogue." className="object-[80%_center]" />
    </div>
  );
}

/** Shop by Bike menu: the bike picker page, the guided build and the motorcycle makers. */
export function BikePanel({ brands }: { brands: BikeBrandDTO[] }) {
  const options = [
    { href: "/shop-by-bike", icon: Bike, title: "Choose your bike", text: "Pick the brand, model and year to see the parts listed for it." },
    { href: BUILD_YOUR_BIKE_PATH, icon: Wrench, title: "Build your bike", text: "Go step by step through the parts listed for your motorcycle." },
  ];
  return (
    <div className="grid gap-10 xl:grid-cols-2 xl:gap-16">
      <ul className="grid grid-cols-2 gap-4">
        {options.map(({ href, icon: Icon, title, text }) => (
          <li key={href}>
            <Link href={href} className="group card-surface card-link flex h-full flex-col p-5">
              <Icon className="size-7 text-brand" strokeWidth={1.5} aria-hidden="true" />
              <span className="type-h4 mt-5">{title}</span>
              <span className="type-small mt-1.5 text-text-muted">{text}</span>
              <ArrowRight
                className="mt-5 size-5 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
      {brands.length > 0 && (
        <div>
          <p className={cn(heading, "border-b border-line pb-4")}>Go straight to a manufacturer</p>
          <ul className="mt-5 flex flex-wrap gap-2.5">
            {brands.map((b) => (
              <li key={b.slug}>
                <Link href={`/shop-by-bike/${b.slug}`} className={chipClass()}>
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Performance menu: PowerTRONIC, FuelX and the performance categories that exist. */
export function PerformancePanel({ categories }: { categories: NavCategory[] }) {
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <div className="flex items-center justify-between gap-6 border-b border-line pb-2">
          <p className={heading}>ECU, fuel tuning and performance parts</p>
          <ArrowLink href={POWERTRONIC.pagePath}>PowerTRONIC guide and FAQs</ArrowLink>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
          {performanceLinks(categories).map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="group flex h-full items-start justify-between gap-4 rounded-lg p-4 transition-colors hover:bg-surface-2">
                <span>
                  <span className="type-h3 block transition-colors group-hover:text-brand">{l.label}</span>
                  <span className="type-small mt-1.5 block max-w-xs text-text-muted">{l.text}</span>
                  {!!l.count && <span className="mt-1.5 block text-[0.8125rem] tabular-nums text-text-muted">{products(l.count)}</span>}
                </span>
                <ArrowRight
                  className="mt-1.5 size-5 shrink-0 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <PhotoLink
        src={PERFORMANCE_PHOTO}
        href={`${POWERTRONIC.pagePath}`}
        title="How PowerTRONIC works"
        text="Features, compatibility check and installation."
        className="object-[center_30%]"
      />
    </div>
  );
}
