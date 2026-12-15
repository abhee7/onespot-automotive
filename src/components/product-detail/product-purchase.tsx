"use client";

import { useState } from "react";
import { Price } from "@/components/shared/price";
import { StockBadge } from "@/components/shared/stock-badge";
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

const chip =
  "inline-flex min-h-10 items-center justify-center rounded-sm border px-4 py-2 font-heading text-xs font-semibold uppercase tracking-[0.12em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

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
      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-6">
        <Price price={purchase.price} compareAtPrice={purchase.compareAtPrice} size="lg" showDiscount />
        {toOrder ? (
          <span className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em] sm:ml-auto">{SUPPLIED_TO_ORDER}</span>
        ) : (
          <StockBadge stock={purchase.stock} lowStockThreshold={product.lowStockThreshold} className="sm:ml-auto" />
        )}
        <p className="basis-full text-xs text-text-muted">
          SKU <span data-testid="sku">{purchase.sku}</span>
        </p>
      </div>

      {options.length > 0 && (
        <div className="mt-6 space-y-5">
          {options.map((o) => {
            const current = selected?.options[o.name];
            return (
              <div key={o.name}>
                <p id={`opt-${o.name.replace(/\W+/g, "-")}`} className="mb-2.5 font-heading text-[11px] font-semibold uppercase tracking-[0.16em]">
                  {o.name}
                  {current && <span className="ml-2 font-medium normal-case tracking-normal text-text-muted">{current}</span>}
                </p>
                <div role="radiogroup" aria-labelledby={`opt-${o.name.replace(/\W+/g, "-")}`} className="flex flex-wrap gap-2">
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
                          chip,
                          active ? "border-brand bg-brand text-ink" : "border-line hover:border-white",
                          !exists && "cursor-not-allowed border-line/50 text-text-muted/40 hover:border-line/50",
                          soldOut && !active && "text-text-muted line-through decoration-text-muted/60",
                        )}
                      >
                        {value}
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

      <div className="mt-8">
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
