const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** ₹12,499 */
export function formatINR(amount: number): string {
  return inr.format(amount);
}

/** Discount percentage (rounded) or null when there is no discount. */
export function discountPercent(price: number, compareAtPrice: number | null | undefined): number | null {
  if (!compareAtPrice || compareAtPrice <= price) return null;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(d: Date | string): string {
  return dateFmt.format(typeof d === "string" ? new Date(d) : d);
}

export function formatDateTime(d: Date | string): string {
  return dateTimeFmt.format(typeof d === "string" ? new Date(d) : d);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export type StockState = "in-stock" | "low-stock" | "out-of-stock";

export function stockState(stock: number, lowStockThreshold: number): StockState {
  if (stock <= 0) return "out-of-stock";
  if (stock <= lowStockThreshold) return "low-stock";
  return "in-stock";
}

// A plain Cloudinary delivery URL: no transformation yet, version segment straight after /upload/.
const CLOUDINARY_PLAIN = /^(https:\/\/res\.cloudinary\.com\/[^/?#]+\/image\/upload\/)(v\d+\/[^?#]+)$/;

/**
 * Unsplash/Cloudinary-friendly resize helper. Leaves other URLs untouched.
 * Cloudinary: only plain `/upload/v123/...` URLs get a width limit (`c_limit` never crops or upscales);
 * URLs that already carry a transformation are returned as they are.
 */
export function imageUrl(url: string, width = 1200): string {
  if (url.startsWith("https://images.unsplash.com/")) {
    const base = url.split("?")[0];
    return `${base}?auto=format&fit=crop&w=${width}&q=80`;
  }
  const cld = CLOUDINARY_PLAIN.exec(url);
  if (cld) return `${cld[1]}c_limit,w_${Math.round(width)}/${cld[2]}`;
  return url;
}
