// Nested categories: two levels, products counted once, main lists unchanged, admin rules, and the in-place conversion of
// the legacy "Performance Electronics" row. Queries run against a small in-memory stand-in, never a database.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Cat = { id: string; name: string; slug: string; tagline: string | null; description: string | null; imageUrl: string | null; sortOrder: number; isActive: boolean; parentId: string | null };
type Args = { where?: Record<string, unknown>; data?: Partial<Cat>; take?: number };
const h = vi.hoisted(() => ({ cats: [] as Cat[], own: {} as Record<string, number>, writes: [] as { op: string; data?: Partial<Cat> }[], products: [] as unknown[], productCalls: [] as Args[] }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requirePermission: async () => ({ id: "u1", role: "ADMIN" }) }));
vi.mock("@/lib/audit", () => ({ audit: async () => {}, reportError: async () => "Something went wrong." }));
vi.mock("@/lib/db", () => {
  const counts = (c: Cat) => ({ ...c, _count: { products: h.own[c.id] ?? 0, children: h.cats.filter((x) => x.parentId === c.id).length } });
  const find = (w: Record<string, unknown> = {}) => h.cats.filter((c) => Object.entries(w).every(([k, v]) => (c as Record<string, unknown>)[k] === v));
  return {
    db: {
      category: {
        findMany: async (a: Args = {}) => find(a.where).sort((x, y) => x.sortOrder - y.sortOrder || x.name.localeCompare(y.name)).map(counts),
        findUnique: async (a: Args) => find(a.where).map(counts)[0] ?? null,
        // only used for "is this name taken" (case-insensitive, optionally excluding one row)
        findFirst: async (a: Args) => {
          const w = a.where as { name: { equals: string }; id?: { not: string } };
          return h.cats.find((c) => c.name.toLowerCase() === w.name.equals.toLowerCase() && c.id !== w.id?.not) ?? null;
        },
        count: async (a: Args = {}) => find(a.where).length,
        aggregate: async (a: Args) => ({ _max: { sortOrder: find(a.where).reduce<number | null>((m, c) => Math.max(m ?? 0, c.sortOrder), null) } }),
        create: async (a: Args) => {
          const row = { ...cat("new", "", null), ...a.data };
          h.writes.push({ op: "create", data: a.data });
          h.cats.push(row);
          return row;
        },
        update: async (a: Args) => {
          const row = find(a.where)[0];
          h.writes.push({ op: "update", data: a.data });
          return Object.assign(row, a.data);
        },
        delete: async (a: Args) => {
          h.writes.push({ op: "delete" });
          const gone = find(a.where)[0];
          h.cats = h.cats.filter((c) => c.id !== (a.where as { id: string }).id);
          return gone;
        },
      },
      product: {
        count: async (a: Args) => h.own[(a.where as { categoryId: string }).categoryId] ?? 0,
        findMany: async (a: Args) => {
          h.productCalls.push(a);
          return h.products.splice(0, a.take ?? h.products.length);
        },
      },
      brand: { findMany: async () => [] },
      motorcycle: { findMany: async () => [] },
      review: { groupBy: async () => [] },
      $transaction: async (fn: (tx: unknown) => unknown) => fn((await import("@/lib/db")).db),
    },
  };
});

import { deleteCategoryAction, saveCategoryAction } from "@/actions/admin/catalog";
import { toggleCategory } from "@/components/shop/shop-query";
import { ECU_CATEGORY } from "@/lib/ecu/families";
import { db } from "@/lib/db";
import { ensureEcuCategory } from "@/services/admin/ecu-category";
import { getProductOptions } from "@/services/admin/products";
import { listCategories } from "@/services/admin/taxonomy";
import * as catalog from "@/services/catalog";
import { adminCategoryScope, categoryScope, publicCategoryWhere } from "@/services/catalog-filters";
import type { CategoryInput } from "@/validations/admin";
import { categories as seedCategories } from "../prisma/seed-data/categories";

function cat(id: string, name: string, parentId: string | null, over: Partial<Cat> = {}): Cat {
  return { id, name, slug: name.toLowerCase().replace(/[^a-z]+/g, "-"), tagline: null, description: null, imageUrl: null, sortOrder: 1, isActive: true, parentId, ...over };
}
const perf = () => cat("perf", "Performance Accessories", null, { sortOrder: 10 });
const ecu = (over: Partial<Cat> = {}) => cat("ecu", ECU_CATEGORY.name, "perf", { slug: ECU_CATEGORY.slug, sortOrder: 11, ...over });
const legacy = (over: Partial<Cat> = {}) => cat("old", "Performance Electronics", null, { slug: ECU_CATEGORY.legacySlug, sortOrder: 11, isActive: false, ...over });

beforeEach(() => {
  h.cats = [cat("exh", "Exhausts", null), perf(), ecu()];
  h.own = { exh: 181, perf: 32, ecu: 5 };
  h.writes = [];
  h.products = [];
  h.productCalls = [];
});

describe("storefront categories", () => {
  it("lists main categories only, with the subcategory nested and its products counted once", async () => {
    const list = await catalog.getCategories();
    expect(list.map((c) => [c.slug, c.productCount])).toEqual([["exhausts", 181], ["performance-accessories", 37]]);
    expect(list[1].children).toMatchObject([{ slug: ECU_CATEGORY.slug, productCount: 5, children: [], parent: { name: "Performance Accessories", slug: "performance-accessories" } }]);
  });

  it("finds a subcategory page by its own address, with its parent", async () => {
    await expect(catalog.getCategoryBySlug(ECU_CATEGORY.slug)).resolves.toMatchObject({ productCount: 5, parent: { slug: "performance-accessories" } });
  });

  it("hides a subcategory that is inactive or whose main category is inactive, and stops counting it", async () => {
    h.cats = [perf(), ecu({ isActive: false })];
    await expect(catalog.getCategoryBySlug(ECU_CATEGORY.slug)).resolves.toBeNull();
    expect((await catalog.getCategories())[0]).toMatchObject({ productCount: 32, children: [] });

    h.cats = [{ ...perf(), isActive: false }, ecu()];
    await expect(catalog.getCategoryBySlug(ECU_CATEGORY.slug)).resolves.toBeNull();
    await expect(catalog.getCategories()).resolves.toEqual([]);
  });

  it("uses one scope for the category and its public subcategories", () => {
    expect(categoryScope(["a"])).toEqual({ AND: [publicCategoryWhere, { OR: [{ slug: { in: ["a"] } }, { parent: { slug: { in: ["a"] } } }] }] });
    expect(adminCategoryScope("id1")).toEqual({ OR: [{ id: "id1" }, { parentId: "id1" }] });
  });

  it("rolls bike facets up to the main category", async () => {
    const main = { slug: "performance-accessories", name: "Performance Accessories", sortOrder: 10 };
    h.products = [
      { category: { slug: ECU_CATEGORY.slug, name: ECU_CATEGORY.name, sortOrder: 1, parent: main } },
      { category: { ...main, parent: null } },
      { category: { slug: "exhausts", name: "Exhausts", sortOrder: 4, parent: null } },
    ];
    await expect(catalog.getBikeCategoryFacets("b", 2022)).resolves.toEqual([
      { slug: "exhausts", name: "Exhausts", count: 1 },
      { slug: "performance-accessories", name: "Performance Accessories", count: 2 },
    ]);
  });

  it("related products: same category, then its main category, then the rest, without repeats", async () => {
    const p = (id: string) => ({ id, images: [], variants: [], category: { name: "C", slug: "c" }, brand: null });
    h.products = [p("a")];
    h.productCalls = [];
    await catalog.getRelatedProducts({ id: "self", category: { slug: ECU_CATEGORY.slug, parent: { slug: "performance-accessories" } } }, 4);
    expect(h.productCalls.map((c) => c.where?.category)).toEqual([{ slug: ECU_CATEGORY.slug }, categoryScope(["performance-accessories"]), undefined]);
    expect(h.productCalls.map((c) => c.where?.id)).toEqual([{ notIn: ["self"] }, { notIn: ["self", "a"] }, { notIn: ["self", "a"] }]);
    expect(h.productCalls.map((c) => c.take)).toEqual([4, 3, 3]);
  });
});

describe("category filter", () => {
  const options = [{ slug: "perf" }, { slug: "ecu", parent: "perf" }, { slug: "exh" }];
  it("ticking a main category replaces its subcategories; ticking a subcategory narrows from its main category", () => {
    expect(toggleCategory(options, ["exh", "ecu"], "perf", true)).toEqual(["exh", "perf"]);
    expect(toggleCategory(options, ["exh", "perf"], "ecu", true)).toEqual(["exh", "ecu"]);
    expect(toggleCategory(options, ["exh", "ecu"], "ecu", false)).toEqual(["exh"]);
  });
});

describe("admin", () => {
  const input = (over: Partial<CategoryInput> = {}): CategoryInput => ({ name: "Air Filters", slug: "air-filters", tagline: "", description: "", imageUrl: "", sortOrder: 2, isActive: true, parentId: "perf", ...over });

  it("lists subcategories under their main category, hidden ones included", async () => {
    h.cats = [ecu({ isActive: false }), perf(), cat("exh", "Exhausts", null)];
    expect((await listCategories()).map((c) => [c.id, c.parentName, c.products, c.childProducts, c.children])).toEqual([
      ["exh", null, 181, 0, 0],
      ["perf", null, 32, 5, 1],
      ["ecu", "Performance Accessories", 5, 0, 0],
    ]);
  });

  it("names product form options Parent › Child", async () => {
    expect((await getProductOptions()).categories.map((c) => c.name)).toEqual(["Exhausts", "Performance Accessories", "Performance Accessories › ECU & Fuel Management"]);
  });

  it("saves a subcategory and a main category", async () => {
    await expect(saveCategoryAction(null, input())).resolves.toEqual({ ok: true });
    expect(h.writes).toMatchObject([{ op: "create", data: { parentId: "perf" } }]);
    await expect(saveCategoryAction("exh", input({ parentId: "" }))).resolves.toEqual({ ok: true });
    expect(h.writes[1]).toMatchObject({ op: "update", data: { parentId: null } });
  });

  it.each([
    ["an unknown parent", "exh", "missing", /no longer exists/],
    ["a subcategory as parent", "exh", "ecu", /main category/],
    ["itself", "exh", "exh", /own parent/],
    ["a parent for a category that has subcategories", "perf", "exh", /has subcategories/],
  ])("refuses %s", async (_n, id, parentId, message) => {
    const res = await saveCategoryAction(id, input({ parentId }));
    expect(res).toMatchObject({ ok: false, error: expect.stringMatching(message), fieldErrors: { parentId: [expect.any(String)] } });
    expect(h.writes).toEqual([]);
  });

  it("refuses to delete a category with products or subcategories", async () => {
    await expect(deleteCategoryAction("exh")).resolves.toMatchObject({ ok: false, error: expect.stringContaining("181 products") });
    h.own = {};
    await expect(deleteCategoryAction("perf")).resolves.toMatchObject({ ok: false, error: expect.stringContaining("1 subcategory") });
    expect(h.writes).toEqual([]);
    await expect(deleteCategoryAction("ecu")).resolves.toEqual({ ok: true });
  });
});

describe("ensureEcuCategory", () => {
  it("converts the legacy row in place, keeps it inactive, and does nothing the second time", async () => {
    h.cats = [perf(), legacy()];
    await expect(ensureEcuCategory(db)).resolves.toEqual({ id: "old" });
    expect(h.cats[1]).toMatchObject({ id: "old", name: ECU_CATEGORY.name, slug: ECU_CATEGORY.slug, tagline: ECU_CATEGORY.tagline, description: ECU_CATEGORY.description, parentId: "perf", isActive: false });
    await ensureEcuCategory(db);
    expect(h.writes).toHaveLength(1);
  });

  it("keeps text an admin has written", async () => {
    h.cats = [perf(), legacy({ name: "Tuning", tagline: "Ours", description: "" })];
    await ensureEcuCategory(db);
    expect(h.cats[1]).toMatchObject({ name: "Tuning", tagline: "Ours", description: ECU_CATEGORY.description, slug: ECU_CATEGORY.slug });
    h.cats = [perf(), ecu({ name: "Renamed", tagline: null })];
    h.writes = [];
    await ensureEcuCategory(db);
    expect(h.writes).toEqual([]);
  });

  it("creates it inactive when there is nothing to convert", async () => {
    h.cats = [perf()];
    await expect(ensureEcuCategory(db)).resolves.toMatchObject({ id: "new" });
    expect(h.writes).toMatchObject([{ op: "create", data: { slug: ECU_CATEGORY.slug, parentId: "perf", isActive: false } }]);
  });

  it("activates only when asked", async () => {
    h.cats = [perf(), ecu({ isActive: false })];
    await ensureEcuCategory(db);
    expect(h.writes).toEqual([]);
    await ensureEcuCategory(db, { activate: true });
    expect(h.writes).toEqual([{ op: "update", data: { isActive: true } }]);
  });

  it("dry run writes nothing", async () => {
    h.cats = [perf()];
    await expect(ensureEcuCategory(db, { dryRun: true, activate: true })).resolves.toBeNull();
    h.cats = [perf(), legacy()];
    await expect(ensureEcuCategory(db, { dryRun: true })).resolves.toEqual({ id: "old" });
    expect(h.writes).toEqual([]);
  });

  it("refuses when the main category is missing, is a subcategory, or the name is taken", async () => {
    h.cats = [legacy()];
    await expect(ensureEcuCategory(db)).rejects.toThrow(/performance-accessories.*not found/);
    h.cats = [{ ...perf(), parentId: "exh" }];
    await expect(ensureEcuCategory(db)).rejects.toThrow(/itself a subcategory/);
    h.cats = [perf(), cat("x", "ecu & fuel management", null, { slug: "ecus" })];
    await expect(ensureEcuCategory(db)).rejects.toThrow(/already exists/);
    expect(h.writes).toEqual([]);
  });
});

describe("seed data", () => {
  it("has exactly the 10 main categories, and any subcategory points at one of them", () => {
    const main = seedCategories.filter((c) => !c.parentSlug).map((c) => c.slug);
    expect(main).toHaveLength(10);
    expect(main).toContain(ECU_CATEGORY.parentSlug);
    for (const c of seedCategories) if (c.parentSlug) expect(main).toContain(c.parentSlug);
  });
});