"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { validateCart } from "@/actions/storefront";
import { formatINR } from "@/lib/format";
import type { LineFitment } from "@/lib/policy/fitment";
import { lineKey, lineLimit, useCart } from "@/lib/stores/cart";

export type LineFitInfo = { fitment: LineFitment | null; electrical: boolean };

/**
 * The last server answer, reused for a minute while the cart holds the same products. The drawer mounts this hook every
 * time it opens, and the server allows a limited number of checks per IP address.
 */
const REUSE_MS = 60_000;
let last: { products: string; at: number; fit: Map<string, LineFitInfo> } | null = null;
const productsOf = (keys: string[]) => [...keys].sort().join("|");
const reusable = () =>
  last && Date.now() - last.at < REUSE_MS && last.products === productsOf(useCart.getState().lines.map((l) => lineKey(l))) ? last.fit : null;

/**
 * Re-prices the persisted cart against the database once after hydration and reports differences.
 * Returns what each line is known to fit (by line key), or null until the server has answered.
 */
export function useCartValidation(enabled: boolean): Map<string, LineFitInfo> | null {
  const ran = useRef(false);
  const [fit, setFit] = useState<Map<string, LineFitInfo> | null>(reusable);
  useEffect(() => {
    if (!enabled || ran.current) return;
    const lines = useCart.getState().lines;
    if (lines.length === 0 || reusable()) return;
    ran.current = true;

    validateCart(lines.map((l) => ({ productId: l.productId, variantId: l.variantId ?? null, quantity: l.quantity })))
      .then((res) => {
        if (!res.ok) return;
        const server = new Map(res.data.lines.map((l) => [lineKey(l), l]));
        const answer = new Map<string, LineFitInfo>(res.data.lines.map((l) => [lineKey(l), { fitment: l.fitment, electrical: l.electrical }]));
        setFit(answer);
        last = { products: productsOf(res.data.lines.filter((l) => l.available).map((l) => lineKey(l))), at: Date.now(), fit: answer };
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
          const limit = lineLimit(s);
          const stockShort = limit < line.quantity || limit < line.maxQuantity;
          if (priceChanged || stockShort || s.toOrder !== (line.toOrder === true)) {
            const quantity = Math.min(line.quantity, limit);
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
                toOrder: s.toOrder,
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
  return fit;
}
