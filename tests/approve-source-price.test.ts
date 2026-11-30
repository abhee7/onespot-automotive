import { describe, expect, it } from "vitest";
import { canPublish, planSourcePriceApproval, type SourcePriceProduct } from "../src/services/admin/pricing";

const base: SourcePriceProduct = {
  price: 0,
  compareAtPrice: null,
  priceApproved: false,
  sourcePrice: 16900,
  sourceCompareAtPrice: null,
  variants: [],
};
const v = (id: string, o: Partial<SourcePriceProduct["variants"][number]> = {}) => ({
  id,
  title: id,
  isActive: true,
  price: 0,
  compareAtPrice: null,
  sourcePrice: 1000,
  sourceCompareAtPrice: null,
  ...o,
});

describe("planSourcePriceApproval", () => {
  it("uses the source price for a product without variants", () => {
    expect(planSourcePriceApproval(base)).toEqual({ ok: true, price: 16900, compareAtPrice: null, variants: [] });
  });

  it("keeps MRP only when the source compare-at is higher", () => {
    expect(planSourcePriceApproval({ ...base, sourceCompareAtPrice: 18000 })).toMatchObject({ ok: true, compareAtPrice: 18000 });
    expect(planSourcePriceApproval({ ...base, sourceCompareAtPrice: 16900 })).toMatchObject({ ok: true, compareAtPrice: null });
    expect(planSourcePriceApproval({ ...base, sourceCompareAtPrice: 100 })).toMatchObject({ ok: true, compareAtPrice: null });
  });

  it("skips already-approved products", () => {
    expect(planSourcePriceApproval({ ...base, priceApproved: true, price: 16900 })).toEqual({ ok: false, reason: "Price already approved" });
  });

  it("never overwrites a manually set price", () => {
    expect(planSourcePriceApproval({ ...base, price: 15000 })).toMatchObject({ ok: false, reason: "Has a manually set Onespot price" });
    // a price equal to the source (e.g. "use source price as starting point") can be approved
    expect(planSourcePriceApproval({ ...base, price: 16900 })).toMatchObject({ ok: true, price: 16900 });
  });

  it("skips products with no source price", () => {
    expect(planSourcePriceApproval({ ...base, sourcePrice: null })).toMatchObject({ ok: false, reason: "No source price" });
    expect(planSourcePriceApproval({ ...base, sourcePrice: 0 })).toMatchObject({ ok: false });
  });

  it("prices every variant from its own source price and uses the lowest active one for the product", () => {
    const plan = planSourcePriceApproval({
      ...base,
      variants: [v("a", { sourcePrice: 17500, sourceCompareAtPrice: 19000 }), v("b", { sourcePrice: 16900 }), v("c", { sourcePrice: 12000, isActive: false })],
    });
    expect(plan).toEqual({
      ok: true,
      price: 16900,
      compareAtPrice: null,
      variants: [
        { id: "a", price: 17500, compareAtPrice: 19000 },
        { id: "b", price: 16900, compareAtPrice: null },
        { id: "c", price: 12000, compareAtPrice: null },
      ],
    });
  });

  it("refuses partial pricing when an active variant has no source price", () => {
    const plan = planSourcePriceApproval({ ...base, variants: [v("a"), v("b", { sourcePrice: null })] });
    expect(plan).toEqual({ ok: false, reason: 'Variant "b" has no source price' });
  });

  it("ignores inactive variants without a source price", () => {
    const plan = planSourcePriceApproval({ ...base, variants: [v("a"), v("b", { sourcePrice: null, isActive: false })] });
    expect(plan).toMatchObject({ ok: true, price: 1000 });
  });

  it("does not overwrite a manually priced variant", () => {
    const plan = planSourcePriceApproval({ ...base, variants: [v("a", { price: 900 }), v("b")] });
    expect(plan).toEqual({ ok: false, reason: 'Variant "a" has a manually set Onespot price' });
  });

  it("skips products with no active variants", () => {
    expect(planSourcePriceApproval({ ...base, variants: [v("a", { isActive: false })] })).toEqual({ ok: false, reason: "No active variants" });
  });

  it("an approved plan satisfies the price part of the publish checklist", () => {
    const p = { ...base, variants: [v("a", { sourcePrice: 2000 }), v("b", { sourcePrice: 2500 })] };
    const plan = planSourcePriceApproval(p);
    if (!plan.ok) throw new Error("expected ok");
    const check = canPublish({
      status: "DRAFT",
      price: plan.price,
      priceApproved: true,
      description: "x",
      categoryId: "c",
      variants: plan.variants.map((x) => ({ isActive: true, price: x.price })),
      images: [{ permission: "UPLOADED" }],
    });
    expect(check).toEqual({ ok: true, missing: [] });
  });
});
