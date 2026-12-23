"use client";

import { useState } from "react";
import { chipClass } from "@/components/shared/chip";
import { Price } from "@/components/shared/price";
import { StockBadge } from "@/components/shared/stock-badge";
import { Badge } from "@/components/ui/badge";
import { variantLabel } from "@/lib/stores/cart";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { cn } from "@/lib/utils";
import { productEnquiryMessage } from "@/lib/whatsapp";
import type { ProductCardDTO, ProductOptionDTO, ProductVariantDTO } from "@/types";
import { BuyBox, type Purchase } from "./buy-box";

type Props = {
  product: ProductCardDTO;
  variants: ProductVariantDTO[];
  options: ProductOptionDTO[];
  /** Variant id from `?variant=` (already validated by the page), if any. */
  initialVariantId: string | null;
  /** Canonical product URL (no query). */
  url: string;
  whatsappNumber: string | null;
  /** See BuyBox. */
  confirmMotorcycle?: string;
  /** Rendered between the price block and the buy box (short description, fit banner). */
  children?: React.ReactNode;
};

function matches(v: ProductVariantDTO, wanted: Record<string, string>, names: string[]) {
  return names.every((n) => v.options[n] === wanted[n]);
}

/** Price, SKU, stock, option selectors and the buy box for the selected variant. */
export function ProductPurchase({ product, variants, options, initialVariantId, url, whatsappNumber, confirmMotorcycle, children }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(
    () => variants.find((v) => v.id === initialVariantId)?.id ?? (variants.find((v) => v.inStock) ?? variants[0])?.id ?? null,
  );
  const selected = variants.find((v) => v.id === selectedId) ?? null;
  const names = options.map((o) => o.name);

  function select(id: string) {
    setSelectedId(id);
    try {
      const next = new URL(window.location.href);
      next.searchParams.set("variant", id);
      window.history.replaceState(window.history.state, "", next);
    } catch {
      /* URL sync is a nicety; selection still works */
    }
  }

  function pick(name: string, value: string) {
    const wanted = { ...(selected?.options ?? {}), [name]: value };
    const found = variants.filter((v) => matches(v, wanted, names));
    const target = found.find((v) => v.inStock) ?? found[0];
    if (target) select(target.id);
  }

  const toOrder = product.toOrder === true;
  const purchase: Purchase = selected
    ? {
        variantId: selected.id,
        variantTitle: variantLabel(selected.title),
        sku: selected.sku ?? product.sku,
        price: selected.price,
        compareAtPrice: selected.compareAtPrice,
        stock: selected.maxQuantity,
        toOrder,
      }
    : { variantId: null, variantTitle: null, sku: product.sku, price: product.price, compareAtPrice: product.compareAtPrice, stock: product.stock, toOrder };

  const shareUrl = selected && variants.length > 1 ? `${url}?variant=${selected.id}` : url;
  const label = purchase.variantTitle && variants.length > 1 ? `${product.name} (${purchase.variantTitle})` : product.name;

  return (
    <>
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Price price={purchase.price} compareAtPrice={purchase.compareAtPrice} size="lg" showDiscount />
          {toOrder ? (
            <Badge variant="neutral">{SUPPLIED_TO_ORDER}</Badge>
          ) : (
            <StockBadge stock={purchase.stock} lowStockThreshold={product.lowStockThreshold} className="text-sm" />
          )}
        </div>
        <p className="mt-3 break-words text-sm text-text-muted">
          SKU: <span data-testid="sku">{purchase.sku}</span>
        </p>
      </div>

      {options.length > 0 && (
        <div className="mt-7 space-y-6">
          {options.map((o) => {
            const current = selected?.options[o.name];
            const labelId = `opt-${o.name.replace(/\W+/g, "-")}`;
            return (
              <div key={o.name}>
                <p id={labelId} className="mb-3 text-[0.9375rem] font-medium">
                  {o.name}
                  {current && <span className="ml-2 font-normal text-text-muted">{current}</span>}
                </p>
                <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-2.5">
                  {o.values.map((value) => {
                    const wanted = { ...(selected?.options ?? {}), [o.name]: value };
                    const combos = variants.filter((v) => matches(v, wanted, names));
                    const exists = combos.length > 0;
                    const soldOut = exists && combos.every((v) => !v.inStock);
                    const active = current === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={!exists}
                        onClick={() => pick(o.name, value)}
                        title={!exists ? "Not available with your other selections" : soldOut ? "Sold out" : undefined}
                        className={cn(
                          chipClass({ active, interactive: exists }),
                          "min-h-11 whitespace-normal sm:min-h-11",
                          !exists && "cursor-not-allowed border-line text-text-muted opacity-50",
                          soldOut && !active && "text-text-muted line-through decoration-text-muted/60",
                        )}
                      >
                        {value}
                        {soldOut && <span className="sr-only"> (sold out)</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {children}

      <div className="mt-7">
        <BuyBox
          product={product}
          purchase={purchase}
          whatsappNumber={whatsappNumber}
          confirmMotorcycle={confirmMotorcycle}
          whatsappMessage={productEnquiryMessage({ name: label, price: purchase.price, url: shareUrl, sku: purchase.sku })}
        />
      </div>
    </>
  );
}