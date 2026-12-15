"use client";

import Link from "next/link";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ProductGrid } from "@/components/products/product-grid";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";

export function WishlistView() {
  const hydrated = useHydrated();
  const items = useWishlist((s) => s.items);
  const clear = useWishlist((s) => s.clear);
  const add = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);

  if (!hydrated) {
    return (
      <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[4/5] w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line px-6 py-24 text-center">
        <Heart className="mb-5 size-10 text-text-muted" strokeWidth={1.25} aria-hidden="true" />
        <h2 className="font-heading text-2xl font-semibold uppercase tracking-tight">Your wishlist is empty</h2>
        <p className="mt-2 max-w-sm text-sm text-text-muted">Tap the heart on any product to save it here for later.</p>
        <Button asChild variant="brand" size="xl" className="mt-8">
          <Link href="/shop">Browse the shop</Link>
        </Button>
      </div>
    );
  }

  const purchasable = items.filter((p) => p.stock > 0);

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
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <p className="text-sm text-text-muted" aria-live="polite">
          <span className="tabular-nums text-white">{items.length}</span> saved {items.length === 1 ? "item" : "items"}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" size="lg" className="rounded-md border-line" onClick={() => {
            clear();
            toast("Wishlist cleared");
          }}>
            <Trash2 data-icon="inline-start" />
            Clear wishlist
          </Button>
          <Button type="button" variant="brand" size="lg" onClick={moveAll} disabled={purchasable.length === 0}>
            <ShoppingBag data-icon="inline-start" />
            Move all to cart
          </Button>
        </div>
      </div>
      <ProductGrid products={items} className="xl:grid-cols-4" />
    </div>
  );
}
