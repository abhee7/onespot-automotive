import "server-only";
import { findFit } from "@/components/bike/fit";
import { db } from "@/lib/db";
import { getCategories, getProducts } from "@/services/catalog";
import { resolveCart } from "@/services/checkout";
import type { BuildGroup, BuildItem } from "./types";

const PER_PAGE = 48;

/**
 * Every public product listed for this motorcycle and model year, grouped by main category. Uses the shop's own
 * compatibility filter and the cart's own fitment data; nothing is inferred.
 */
export async function getBuildGroups(motorcycleSlug: string, year: number): Promise<BuildGroup[]> {
  const page = (n: number) => getProducts({ bike: motorcycleSlug, year, perPage: PER_PAGE, page: n });
  const [first, categories] = await Promise.all([page(1), getCategories()]);
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.pageCount - 1) }, (_, i) => page(i + 2)));
  const products = [...new Map([first, ...rest].flatMap((r) => r.items).map((p) => [p.id, p])).values()];
  if (!products.length) return [];

  const lines = await resolveCart(db, products.map((p) => ({ productId: p.id, variantId: p.variantId, quantity: 1 })));
  const byId = new Map(lines.map((l) => [l.productId, l]));

  const mainOf = new Map(categories.flatMap((c) => [c, ...c.children].map((x) => [x.slug, { slug: c.slug, name: c.name }] as const)));
  const groups = new Map<string, BuildGroup>(categories.map((c) => [c.slug, { slug: c.slug, name: c.name, items: [] }]));
  const other: BuildGroup = { slug: "other", name: "Other parts", items: [] };

  for (const p of products) {
    const line = byId.get(p.id);
    const fitment = line?.fitment ?? null;
    const options = p.variantCount > 1;
    // made for one motorcycle: the customer confirms it on the product page
    const confirm = p.toOrder === true || fitment?.kind === "listing";
    const state: BuildItem["state"] = p.stock <= 0 && !p.toOrder ? "out" : confirm ? "confirm" : options ? "options" : line?.available ? "cart" : "page";
    // a verified ECU listing is verified for its own motorcycle, never for the rider's: the garage knows no variant
    const row = fitment?.kind === "list" ? findFit(fitment.rows.filter((r) => r.verified), motorcycleSlug, year) : null;
    const main = mainOf.get(p.category.slug);
    (groups.get(main?.slug ?? "") ?? other).items.push({
      id: p.id,
      slug: p.slug,
      name: p.name,
      sku: p.sku,
      brand: p.brand?.name ?? null,
      price: options ? p.priceFrom : p.price,
      compareAtPrice: options ? null : p.compareAtPrice,
      stock: p.stock,
      image: p.image?.url ?? null,
      variantId: p.variantId,
      variantTitle: p.variantTitle,
      toOrder: p.toOrder === true,
      from: options,
      state,
      verified: row !== null,
      madeFor: fitment?.kind === "listing" ? fitment.motorcycle : null,
      electrical: line?.electrical ?? false,
    });
  }

  // what can be bought now comes first
  const rank = (i: BuildItem) => (i.state === "out" ? 1 : 0);
  return [...groups.values(), other].filter((g) => g.items.length > 0).map((g) => ({ ...g, items: g.items.sort((a, b) => rank(a) - rank(b)) }));
}
