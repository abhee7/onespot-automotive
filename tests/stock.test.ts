import { describe, expect, it, vi } from "vitest";
import { syncVariantProductStock, variantLogNote, variantStockTotal } from "@/services/stock";
import { stockAdjustSchema } from "@/validations/admin";

describe("variantStockTotal", () => {
  it("adds up active variants only and never counts negative stock", () => {
    expect(
      variantStockTotal([
        { stock: 3, isActive: true },
        { stock: 2, isActive: true },
        { stock: 7, isActive: false },
        { stock: -4, isActive: true },
      ]),
    ).toBe(5);
  });
  it("is 0 with no stock", () => {
    expect(variantStockTotal([{ stock: 0, isActive: true }])).toBe(0);
  });
});

describe("syncVariantProductStock", () => {
  const fakeTx = (variants: { stock: number; isActive: boolean }[]) => {
    const update = vi.fn().mockResolvedValue({});
    const tx = { $queryRaw: vi.fn().mockResolvedValue([]), productVariant: { findMany: vi.fn().mockResolvedValue(variants) }, product: { update } };
    return { tx: tx as unknown as Parameters<typeof syncVariantProductStock>[0], update };
  };

  it("writes the active-variant total onto the product", async () => {
    const { tx, update } = fakeTx([
      { stock: 1, isActive: true },
      { stock: 4, isActive: true },
    ]);
    await expect(syncVariantProductStock(tx, "p1")).resolves.toBe(5);
    expect(update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { stock: 5 } });
  });

  it("leaves products without variants alone", async () => {
    const { tx, update } = fakeTx([]);
    await expect(syncVariantProductStock(tx, "p1")).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});

describe("variantLogNote", () => {
  it("names the variant and keeps the admin note", () => {
    expect(variantLogNote("Black / M", "Supplier delivery")).toBe("Variant: Black / M · Supplier delivery");
  });
  it("omits the Shopify Default Title placeholder", () => {
    expect(variantLogNote("Default Title", "")).toBeNull();
    expect(variantLogNote("Default Title", "Restocked")).toBe("Restocked");
  });
});

describe("stockAdjustSchema", () => {
  const base = { productId: "p1", mode: "delta" as const, quantity: 2, reason: "RESTOCK" as const, note: "" };
  it("accepts an adjustment with or without a variant", () => {
    expect(stockAdjustSchema.safeParse(base).success).toBe(true);
    expect(stockAdjustSchema.safeParse({ ...base, variantId: "v1" }).success).toBe(true);
  });
  it("rejects an empty variant id", () => {
    expect(stockAdjustSchema.safeParse({ ...base, variantId: "" }).success).toBe(false);
  });
});
