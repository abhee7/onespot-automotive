"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Minus, Plus, ShoppingBag, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { useHydrated } from "@/hooks/use-hydrated";
import { lineLimit, MAX_PER_LINE, useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types";

/** What is actually being bought: the selected variant's data, or the product's own for plain products. */
export type Purchase = {
  variantId: string | null;
  variantTitle: string | null;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  toOrder: boolean;
};

type Props = {
  product: ProductCardDTO;
  purchase: Purchase;
  whatsappMessage: string;
  whatsappNumber: string | null;
  /** Motorcycle this listing is for. When set, the customer must confirm it before the item can be added. */
  confirmMotorcycle?: string;
};

export function BuyBox({ product, purchase, whatsappMessage, whatsappNumber, confirmMotorcycle }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const add = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);
  const wished = useWishlist((s) => s.items.some((i) => i.id === product.id));
  const toggleWishlist = useWishlist((s) => s.toggle);
  const max = lineLimit(purchase);
  const out = max === 0;
  const [qty, setQty] = useState(1);
  const confirmId = useId();
  const confirmRef = useRef<HTMLInputElement>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmError, setConfirmError] = useState(false);
  const isWished = hydrated && wished;
  const quantity = Math.min(qty, Math.max(1, max));

  function addToCart(): number {
    if (confirmMotorcycle && !confirmed) {
      setConfirmError(true);
      confirmRef.current?.focus();
      return 0;
    }
    const result = add(
      {
        id: product.id,
        slug: product.slug,
        name: product.name,
        sku: purchase.sku,
        price: purchase.price,
        compareAtPrice: purchase.compareAtPrice,
        stock: purchase.stock,
        toOrder: purchase.toOrder,
        image: product.image?.url ?? null,
        variantId: purchase.variantId,
        variantTitle: purchase.variantTitle,
      },
      quantity,
    );
    if (result === 0) toast.error("This item is out of stock");
    return result;
  }

  return (
    <div className="space-y-4">
      {!out && (
        <div className="flex flex-wrap items-center gap-4">
          <span id="qty-label" className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em]">
            Quantity
          </span>
          <div role="group" aria-labelledby="qty-label" className="inline-flex h-11 items-center rounded-md border border-line">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              aria-label="Decrease quantity"
              className="flex size-11 items-center justify-center transition-colors hover:text-brand disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <output aria-live="polite" className="w-10 text-center text-sm font-semibold tabular-nums">
              {quantity}
            </output>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(max, q + 1))}
              disabled={quantity >= max}
              aria-label="Increase quantity"
              className="flex size-11 items-center justify-center transition-colors hover:text-brand disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
          {purchase.toOrder || purchase.stock > MAX_PER_LINE ? <span className="text-xs text-text-muted">Max {MAX_PER_LINE} per order</span> : null}
        </div>
      )}

      {confirmMotorcycle && !out && (
        <div className={cn("rounded-md border p-4", confirmError ? "border-danger" : "border-line")}>
          <label htmlFor={confirmId} className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
            <input
              ref={confirmRef}
              id={confirmId}
              type="checkbox"
              checked={confirmed}
              onChange={(e) => {
                setConfirmed(e.target.checked);
                if (e.target.checked) setConfirmError(false);
              }}
              aria-invalid={confirmError}
              aria-describedby={confirmError ? `${confirmId}-error` : undefined}
              className="mt-1 size-4 shrink-0 accent-brand"
            />
            <span>
              My motorcycle matches this listing: <strong className="font-semibold">{confirmMotorcycle}</strong>
            </span>
          </label>
          {confirmError && (
            <p id={`${confirmId}-error`} role="alert" className="mt-2 pl-7 text-xs text-danger">
              Confirm your motorcycle first, or message us if you are not sure.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          type="button"
          variant="brand"
          size="xl"
          disabled={out}
          onClick={() => {
            if (addToCart() > 0) {
              toast.success("Added to cart", {
                description: purchase.variantTitle ? `${product.name} · ${purchase.variantTitle}` : product.name,
              });
              openCart();
            }
          }}
        >
          <ShoppingBag data-icon="inline-start" />
          {out ? "Out of stock" : "Add to cart"}
        </Button>
        <Button
          type="button"
          variant="outline-light"
          size="xl"
          disabled={out}
          onClick={() => {
            if (addToCart() > 0) router.push("/checkout");
          }}
        >
          <Zap data-icon="inline-start" />
          Buy now
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <WhatsAppButton
          message={whatsappMessage}
          productId={product.id}
          whatsappNumber={whatsappNumber}
          label="Enquire on WhatsApp"
          variant="outline"
          className="w-full rounded-md border-line"
        />
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-pressed={isWished}
          className={cn("w-full rounded-md border-line", isWished && "border-brand text-brand")}
          onClick={() => {
            const added = toggleWishlist(product);
            toast(added ? "Saved to wishlist" : "Removed from wishlist", { description: product.name });
          }}
        >
          <Heart data-icon="inline-start" className={cn(isWished && "fill-brand")} />
          {isWished ? "In wishlist" : "Add to wishlist"}
        </Button>
      </div>
    </div>
  );
}
