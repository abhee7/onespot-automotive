"use client";

import Link from "next/link";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ProductGrid } from "@/components/products/product-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductGridSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";

const TOOLBAR = "mb-8 flex flex-col justify-between gap-5 sm:mb-10 lg:flex-row lg:items-end";

export function WishlistView() {
  const hydrated = useHydrated();
  const items = useWishlist((s) => s.items);
  const clear = useWishlist((s) => s.clear);
  const add = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);

  if (!hydrated) {
    return (
      <>
        <div aria-hidden="true" className={TOOLBAR}>
          <div className="skeleton h-6 w-32" />
          <div className="skeleton h-11 w-full sm:w-80" />
        </div>
        <ProductGridSkeleton count={4} />
      </>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        as="h2"
        icon={Heart}
        title="Your wishlist is empty"
        description="Tap the heart on any product to save it here for later. It stays on this device, and you do not need an account."
        action={{ href: "/shop", label: "Browse the shop" }}
      >
        <Button asChild variant="outline-light" size="lg">
          <Link href="/shop-by-bike">Shop by bike</Link>
        </Button>
      </EmptyState>
    );
  }

  // products with options, and ECU listings supplied to order, need a choice on their own page first
  const purchasable = items.filter((p) => p.stock > 0 && !p.toOrder && (p.variantCount ?? 0) <= 1);

  function moveAll() {
    let added = 0;
    for (const p of purchasable) {
      const qty = add({
        id: p.id,
        slug: p.slug,
        name: p.name,
        sku: p.sku,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        stock: p.stock,
        image: p.image?.url ?? null,
        // the shop sells the variant: without it the cart check drops the line again
        variantId: p.variantId ?? null,
        variantTitle: p.variantTitle ?? null,
      });
      if (qty > 0) added++;
    }
    const skipped = items.length - added;
    if (added === 0) {
      toast.error("None of these items can be added from here right now.");
      return;
    }
    toast.success(`Added ${added} ${added === 1 ? "item" : "items"} to your cart`, {
      description: skipped > 0 ? `${skipped} ${skipped === 1 ? "item was" : "items were"} skipped: out of stock, or ordered from the product page.` : undefined,
    });
    openCart();
  }

  return (
    <div>
      <div className={TOOLBAR}>
        <div>
          <h2 className="type-h3" aria-live="polite">
            <span className="tabular-nums">{items.length}</span> saved {items.length === 1 ? "item" : "items"}
          </h2>
          <p className="mt-1.5 max-w-xl text-[0.9375rem] leading-relaxed text-text-muted">
            Saved on this device only. Price and stock are from when you saved the item; the product page shows the latest.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <Button
            type="button"
            variant="outline-light"
            size="lg"
            onClick={() => {
              clear();
              toast("Wishlist cleared");
            }}
          >
            <Trash2 data-icon="inline-start" />
            Clear wishlist
          </Button>
          <Button type="button" variant="brand" size="lg" onClick={moveAll} disabled={purchasable.length === 0}>
            <ShoppingBag data-icon="inline-start" />
            Move all to cart
          </Button>
        </div>
      </div>
      <ProductGrid products={items} priorityCount={4} />
    </div>
  );
}
