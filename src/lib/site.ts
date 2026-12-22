// Client-safe site helpers (no server imports here).

export function siteUrl(): string {
  // Explicit setting → Vercel's production domain (auto-exposed system env) → this deployment's URL → local dev
  const prod = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (prod ? `https://${prod}` : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  return url.replace(/\/$/, "");
}

export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/shop-by-bike", label: "Shop by Bike" },
  { href: "/categories", label: "Categories" },
  { href: "/brands", label: "Brands" },
  { href: "/modifications", label: "Modifications" },
  { href: "/our-work", label: "Our Work" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

/** The workshop on Google Maps (Dhayari, Pune). `cid` is the shop's own Google listing, taken from the owner's Maps link. */
const SHOP_LAT_LNG = "18.4553556,73.8109118";
export const SHOP_MAP = {
  placeUrl: "https://www.google.com/maps?cid=18061385648824263903",
  directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${SHOP_LAT_LNG}`,
  embedUrl: `https://www.google.com/maps?q=${SHOP_LAT_LNG}&z=17&output=embed`,
} as const;

/** The address line already names the city (the full postal address is stored there), so the city line is not repeated. */
export function addressHasCity(addressLine: string | null, city: string): boolean {
  return !!addressLine && addressLine.toLowerCase().includes(city.trim().toLowerCase());
}

/** Label used everywhere demo content is shown. */
export const DEMO_LABEL = "Demo content";
