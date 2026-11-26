"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Minus, Plus, ShoppingBag, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types";

type Props = {
  product: ProductCardDTO;
  whatsappMessage: string;
  whatsappNumber: string | null;
};

export function BuyBox({ product, whatsappMessage, whatsappNumber }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const add = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);
  const wished = useWishlist((s) => s.items.some((i) => i.id === product.id));
  const toggleWishlist = useWishlist((s) => s.toggle);
  const max = Math.max(0, Math.min(product.stock, 10));
  const out = max === 0;
  const [qty, setQty] = useState(1);
  const isWished = hydrated && wished;

  function addToCart(): number {
    const result = add(
      {
        id: product.id,
        slug: product.slug,
        name: product.name,
        sku: product.sku,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        stock: product.stock,
        image: product.image?.url ?? null,
      },
      qty,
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
              disabled={qty <= 1}
              aria-label="Decrease quantity"
              className="flex size-11 items-center justify-center transition-colors hover:text-brand disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <output aria-live="polite" className="w-10 text-center text-sm font-semibold tabular-nums">
              {qty}
            </output>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(max, q + 1))}
              disabled={qty >= max}
              aria-label="Increase quantity"
              className="flex size-11 items-center justify-center transition-colors hover:text-brand disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
          {max < product.stock || product.stock > 10 ? <span className="text-xs text-text-muted">Max 10 per order</span> : null}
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
              toast.success("Added to cart", { description: product.name });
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
