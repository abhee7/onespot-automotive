// Regression net for "what may the public see". Every storefront catalogue query is run against a recording fake client
// and its filters are checked, so a query added for nested categories or FuelX cannot silently skip the rules.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Call = { model: string; op: string; args: Record<string, unknown> };
const h = vi.hoisted(() => ({ calls: [] as Call[], rows: {} as Record<string, unknown[]> }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => {
  const model = (name: string) =>
    new Proxy(
      {},
      {
        get: (_t, op: string) => async (args: Record<string, unknown> = {}) => {
          h.calls.push({ model: name, op, args });
          const rows = h.rows[name] ?? [];
          if (op === "count") return rows.length;
          return op === "findMany" || op === "groupBy" ? rows : (rows[0] ?? null);
        },
      },
    );
  return { db: new Proxy({}, { get: (_t, name: string) => model(name) }) };
});

import sitemap from "@/app/sitemap";
import * as catalog from "@/services/catalog";
import { categoryScope } from "@/services/catalog-filters";
import { publicImageWhere, publicProductWhere, purchasableVariantWhere } from "@/services/visibility";

beforeEach(() => {
  h.calls.length = 0;
  h.rows = {};
});
const calls = (model: string) => h.calls.filter((c) => c.model === model);
/** every `key` object found anywhere inside a query */
function nested(o: unknown, key: string): unknown[] {
  if (!o || typeof o !== "object") return [];
  return Object.entries(o).flatMap(([k, v]) => [...(k === key ? [v] : []), ...nested(v, key)]);
}

describe("visibility rules", () => {
  it("public product = published, active, approved and priced (itself or through a purchasable variant)", () => {
    expect(publicProductWhere).toEqual({
      status: "PUBLISHED",
      isActive: true,
      priceApproved: true,
      OR: [{ price: { gt: 0 } }, { variants: { some: { isActive: true, price: { gt: 0 } } } }],
    });
    expect(purchasableVariantWhere).toEqual({ isActive: true, price: { gt: 0 } });
  });

  it("public image = UPLOADED and nothing else", () => expect(publicImageWhere).toEqual({ permission: "UPLOADED" }));
});

describe("storefront queries", () => {
  const related = { id: "p1", category: { slug: "c" } };
  const queries: [string, () => Promise<unknown>][] = [
    ["shop list", () => catalog.getProducts({})],
    ["every filter at once", () => catalog.getProducts({ q: "ecu", category: ["c"], brand: ["b"], availability: "in-stock", bike: "ktm-390-duke", year: 2022 })],
    ["price sort", () => catalog.getProducts({ sort: "price-asc", minPrice: 1 })],
    ["header search", () => catalog.searchProducts("ecu")],
    ["featured", () => catalog.getFeaturedProducts()],
    ["best sellers", () => catalog.getBestSellers()],
    ["product page", () => catalog.getProductBySlug("x")],
    ["related products", () => catalog.getRelatedProducts(related)],
    ["bike category facets", () => catalog.getBikeCategoryFacets("ktm-390-duke", 2022)],
    ["bike product count", () => catalog.countProductsForBike("ktm-390-duke", 2022)],
    ["sitemap products", () => catalog.getSitemapProducts()],
    ["product slugs", () => catalog.getProductSlugs()],
    ["product count", () => catalog.getPublicProductCount()],
  ];

  it.each(queries)("%s: only public products and uploaded images", async (_name, run) => {
    await run();
    const products = calls("product");
    expect(products.length).toBeGreaterThan(0);
    for (const c of products) {
      expect(c.args.where).toMatchObject(publicProductWhere);
      for (const img of nested(c.args.include, "images")) expect(img).toMatchObject({ where: publicImageWhere });
      for (const v of nested(c.args.include, "variants")) expect(v).toMatchObject({ where: purchasableVariantWhere });
    }
  });

  it("counts only public products for categories, brands and bikes", async () => {
    await catalog.getCategories();
    await catalog.getBrands();
    await catalog.getBikeBrands();
    expect(calls("category")[0].args).toMatchObject({ where: { isActive: true }, include: { _count: { select: { products: { where: publicProductWhere } } } } });
    expect(calls("brand")[0].args).toMatchObject({ where: { isActive: true }, include: { _count: { select: { products: { where: publicProductWhere } } } } });
    expect(nested(calls("motorcycleBrand")[0].args, "compatibility")).toEqual([{ where: { product: publicProductWhere } }]);
  });

  it("shows product reviews only for public products, and only when approved", async () => {
    await catalog.getReviews();
    expect(calls("review")[0].args.where).toEqual({ isApproved: true, OR: [{ productId: null }, { product: publicProductWhere }] });
  });

  it("sitemap lists active categories and public products", async () => {
    h.rows.product = [{ slug: "public-part", updatedAt: new Date(0) }];
    h.rows.category = [{ slug: "exhausts", updatedAt: new Date(0) }];
    const urls = (await sitemap()).map((u) => u.url);
    expect(urls.some((u) => u.endsWith("/products/public-part"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/categories/exhausts"))).toBe(true);
    expect(calls("product")[0].args.where).toEqual(publicProductWhere);
    // a subcategory is listed only while its main category is active too
    expect(calls("category")[0].args.where).toEqual({ isActive: true, OR: [{ parentId: null }, { parent: { isActive: true } }] });
  });
});

describe("categories without subcategories", () => {
  it("filters by the chosen category slugs", async () => {
    await catalog.getProducts({ category: ["exhausts", "tyres"] });
    expect(calls("product")[0].args.where).toMatchObject({ AND: [{ category: categoryScope(["exhausts", "tyres"]) }] });
  });

  it("groups bike facets by category, in display order, counting each product once", async () => {
    const c = (slug: string, sortOrder: number) => ({ category: { slug, name: slug, sortOrder, parent: null } });
    h.rows.product = [c("tyres", 2), c("exhausts", 1), c("tyres", 2)];
    await expect(catalog.getBikeCategoryFacets("ktm-390-duke", 2022)).resolves.toEqual([
      { slug: "exhausts", name: "exhausts", count: 1 },
      { slug: "tyres", name: "tyres", count: 2 },
    ]);
  });

  it("an inactive category has no page", async () => {
    h.rows.category = [{ id: "c1", name: "Exhausts", slug: "exhausts", _count: { products: 1 } }];
    await expect(catalog.getCategoryBySlug("exhausts")).resolves.toMatchObject({ slug: "exhausts", productCount: 1 });
    await expect(catalog.getCategoryBySlug("hidden")).resolves.toBeNull();
  });
});

describe("motorcycle selector", () => {
  const bike = { id: "m1", slug: "ktm-390-duke", modelSlug: "390-duke", model: "390 Duke", segment: null, engineCc: 373, imageUrl: null, yearFrom: 2017, yearTo: 2019, _count: { compatibility: 0 }, brand: { name: "KTM", slug: "ktm", country: null } };

  it("matches on an active bike; an exact year list decides, otherwise the inclusive range (open bounds inherit the bike's)", () => {
    expect(catalog.fitmentWhere("ktm-390-duke", 2022)).toEqual({
      motorcycle: { slug: "ktm-390-duke", isActive: true, brand: { isActive: true } },
      AND: [
        {
          OR: [
            { years: { has: 2022 } },
            {
              years: { isEmpty: true },
              AND: [{ OR: [{ yearFrom: null }, { yearFrom: { lte: 2022 } }] }, { OR: [{ yearTo: null }, { yearTo: { gte: 2022 } }] }],
            },
          ],
        },
      ],
    });
  });

  it("offers each production year once, newest first", () => {
    expect(catalog.modelYears(2017, 2019)).toEqual([2019, 2018, 2017]);
    expect(catalog.modelYears(2020, 2020)).toEqual([2020]);
    expect(catalog.modelYears(2020, null)[0]).toBe(Math.max(2020, new Date().getFullYear()));
  });

  it("accepts boundary years only, and never a non-integer", async () => {
    h.rows.motorcycle = [bike];
    for (const year of [2017, 2019]) await expect(catalog.getBikeSelection("ktm", "390-duke", year)).resolves.toMatchObject({ year });
    for (const year of [2016, 2020, 2018.5, NaN]) await expect(catalog.getBikeSelection("ktm", "390-duke", year)).resolves.toBeNull();
    expect(calls("motorcycle")[0].args.where).toEqual({ modelSlug: "390-duke", isActive: true, brand: { slug: "ktm", isActive: true } });
  });

  it("hides manufacturers without active models", async () => {
    h.rows.motorcycleBrand = [
      { id: "b1", name: "KTM", slug: "ktm", country: null, motorcycles: [bike] },
      { id: "b2", name: "Empty", slug: "empty", country: null, motorcycles: [] },
    ];
    expect((await catalog.getBikeBrands()).map((b) => b.slug)).toEqual(["ktm"]);
  });

  it("keeps unverified fitment marked unverified and drops inactive bikes on the product page", async () => {
    const compat = (over: object, verified: boolean | null) => ({ yearFrom: null, yearTo: null, notes: null, verified, source: "IMPORTED", motorcycle: { ...bike, isActive: true, brand: { ...bike.brand, sortOrder: 1, isActive: true }, ...over } });
    h.rows.product = [
      {
        id: "p1", name: "ECU", slug: "ecu", sku: "E", price: 100, compareAtPrice: null, stock: 1, lowStockThreshold: 1, isFeatured: false, isSample: false, shortDescription: "s", description: "d",
        specs: [], features: [], tags: [], images: [], variants: [], reviews: [], category: { name: "C", slug: "c" }, brand: null,
        compatibility: [compat({}, false), compat({ slug: "off", isActive: false }, true)],
      },
    ];
    const p = await catalog.getProductBySlug("ecu");
    expect(p?.fitment).toEqual([expect.objectContaining({ motorcycleSlug: "ktm-390-duke", verified: false, yearFrom: 2017, yearTo: 2019 })]);
  });
});
