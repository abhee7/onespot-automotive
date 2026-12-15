import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/site";
import { getSitemapProducts } from "@/services/catalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = ["/", "/shop", "/categories", "/modifications", "/our-work", "/about", "/contact", "/powertronic", "/brands/race-dynamics/powertronic"];
  try {
    const [products, categories, mods] = await Promise.all([
      getSitemapProducts(), // public products only (published, approved, priced)
      db.category.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
      db.modification.findMany({ where: { isPublished: true }, select: { slug: true, updatedAt: true } }),
    ]);
    return [
      ...staticRoutes.map((p) => ({ url: absoluteUrl(p) })),
      ...categories.map((c) => ({ url: absoluteUrl(`/categories/${c.slug}`), lastModified: c.updatedAt })),
      ...products.map((p) => ({ url: absoluteUrl(`/products/${p.slug}`), lastModified: p.updatedAt })),
      ...mods.map((m) => ({ url: absoluteUrl(`/modifications/${m.slug}`), lastModified: m.updatedAt })),
    ];
  } catch {
    return staticRoutes.map((p) => ({ url: absoluteUrl(p) }));
  }
}
