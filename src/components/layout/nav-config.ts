// Main navigation of the storefront, shared by the header, the mobile menu and the footer. Client-safe.
import { ECU_CATEGORY, FUELX } from "@/lib/ecu/families";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import type { CategoryDTO } from "@/types";

/** The part of a category the menus need. The layout sends it to the browser on every page, so keep it small. */
export type NavCategory = {
  name: string;
  slug: string;
  tagline: string | null;
  imageUrl: string | null;
  productCount: number;
  children: { name: string; slug: string; productCount: number }[];
};

export function toNavCategories(categories: CategoryDTO[]): NavCategory[] {
  return categories.map((c) => ({
    name: c.name,
    slug: c.slug,
    tagline: c.tagline,
    imageUrl: c.imageUrl,
    productCount: c.productCount,
    children: c.children.map((s) => ({ name: s.name, slug: s.slug, productCount: s.productCount })),
  }));
}

export const BUILD_YOUR_BIKE_PATH = "/build-your-bike";
export const ORDER_PATH = "/order-support";
export const ACCOUNT_PATH = "/account";

export type NavSection = "home" | "shop" | "bike" | "brands" | "performance" | "modifications" | "about" | "contact";

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Which menu item the current page belongs to. The ECU collections live under /brands and /categories but count as Performance. */
export function navSection(pathname: string): NavSection | null {
  if (pathname === "/") return "home";
  if ([POWERTRONIC.pagePath, POWERTRONIC.listPath, FUELX.listPath, `/categories/${ECU_CATEGORY.slug}`].some((p) => under(pathname, p))) {
    return "performance";
  }
  if (["/shop", "/categories", "/products"].some((p) => under(pathname, p))) return "shop";
  if (under(pathname, "/shop-by-bike") || under(pathname, BUILD_YOUR_BIKE_PATH)) return "bike";
  if (under(pathname, "/brands")) return "brands";
  if (under(pathname, "/modifications") || under(pathname, "/our-work")) return "modifications";
  if (under(pathname, "/about")) return "about";
  if (under(pathname, "/contact")) return "contact";
  return null;
}

/** aria-current for a menu link: "page" on the page itself, "true" on the section it belongs to. */
export function ariaCurrent(pathname: string, href: string, inSection: boolean): "page" | "true" | undefined {
  if (pathname === href) return "page";
  return inSection ? "true" : undefined;
}

export type PerformanceLink = { href: string; label: string; text: string; count?: number };

/** PowerTRONIC and FuelX collections, plus the performance categories that exist in the database. */
export function performanceLinks(categories: NavCategory[]): PerformanceLink[] {
  const main = categories.find((c) => c.slug === ECU_CATEGORY.parentSlug);
  const ecu = [...categories, ...categories.flatMap((c) => c.children)].find((c) => c.slug === ECU_CATEGORY.slug);
  return [
    { href: POWERTRONIC.listPath, label: "PowerTRONIC", text: "Race Dynamics' piggyback ECU, listed by motorcycle and model year." },
    { href: FUELX.listPath, label: FUELX.name, text: "Race Dynamics' plug-in fuel-injection optimisers, listed by motorcycle." },
    ...(ecu ? [{ href: `/categories/${ecu.slug}`, label: ecu.name, text: "Every ECU and fuel-tuning listing in one place.", count: ecu.productCount }] : []),
    ...(main ? [{ href: `/categories/${main.slug}`, label: main.name, text: main.tagline ?? "All performance parts.", count: main.productCount }] : []),
  ];
}
