"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { validateCart } from "@/actions/storefront";
import { formatINR } from "@/lib/format";
import { lineKey, useCart } from "@/lib/stores/cart";

/** Re-prices the persisted cart against the database once after hydration and reports differences. */
export function useCartValidation(enabled: boolean) {
  const ran = useRef(false);
  useEffect(() => {
    if (!enabled || ran.current) return;
    const lines = useCart.getState().lines;
    if (lines.length === 0) return;
    ran.current = true;

    validateCart(lines.map((l) => ({ productId: l.productId, variantId: l.variantId ?? null, quantity: l.quantity })))
      .then((res) => {
        if (!res.ok) return;
        const server = new Map(res.data.lines.map((l) => [lineKey(l), l]));
        const { remove, add } = useCart.getState();
        for (const line of useCart.getState().lines) {
          const key = lineKey(line);
          const s = server.get(key);
          if (!s || !s.available) {
            remove(key);
            toast.warning(`${line.name} is no longer available and was removed from your cart.`);
            continue;
          }
          const priceChanged = s.price !== line.price;
          const stockShort = s.stock < line.quantity || s.stock < line.maxQuantity;
          if (priceChanged || stockShort) {
            const quantity = Math.min(line.quantity, s.stock, 10);
            remove(key);
            add(
              {
                id: line.productId,
                variantId: line.variantId ?? null,
                variantTitle: line.variantTitle ?? null,
                slug: line.slug,
                name: line.name,
                sku: line.sku,
                price: s.price,
                compareAtPrice: line.compareAtPrice,
                stock: s.stock,
                image: line.image,
              },
              quantity,
            );
            if (priceChanged) toast.info(`Price updated for ${line.name}: now ${formatINR(s.price)}.`);
            if (quantity < line.quantity) toast.warning(`Only ${s.stock} of ${line.name} in stock. Quantity adjusted.`);
          }
        }
      })
      .catch(() => {
        /* offline or server error: keep the local cart; checkout re-validates on the server */
      });
  }, [enabled]);
}
