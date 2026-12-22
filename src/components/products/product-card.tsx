"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, ShoppingBag, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { Price } from "@/components/shared/price";
import { RatingStars } from "@/components/shared/rating-stars";
import { StockBadge } from "@/components/shared/stock-badge";
import { useHydrated } from "@/hooks/use-hydrated";
import { discountPercent, imageUrl } from "@/lib/format";
import { useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types";

const SIZES = "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw";

export function ProductCard({ product, priority = false }: { product: ProductCardDTO; priority?: boolean }) {
  const hydrated = useHydrated();
  const wishlisted = useWishlist((s) => s.items.some((i) => i.id === product.id));
  const toggleWishlist = useWishlist((s) => s.toggle);
  const addToCart = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);

  const multi = (product.variantCount ?? 0) > 1;
  // ECU / FuelX listings are ordered from the product page, where the customer confirms the motorcycle
  const toOrder = product.toOrder === true;
  const out = product.stock <= 0 && !toOrder;
  const pct = discountPercent(product.price, product.compareAtPrice);
  const isWished = hydrated && wishlisted;

  function onWishlist() {
    const added = toggleWishlist(product);
    toast(added ? "Saved to wishlist" : "Removed from wishlist", { description: product.name });
  }

  function onAdd() {
    const qty = addToCart({
      id: product.id,
      slug: product.slug,
      name: product.name,
      sku: product.sku,
      price: product.price,
      compareAtPrice: product.compareAtPrice,
      stock: product.stock,
      image: product.image?.url ?? null,
      variantId: product.variantId ?? null,
      variantTitle: product.variantTitle ?? null,
    });
    if (qty === 0) {
      toast.error("This item is out of stock");
      return;
    }
    toast.success("Added to cart", { description: product.name });
    openCart();
  }

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/5] overflow-hidden rounded-md border border-line bg-surface">
        {product.image ? (
          <Image
            src={imageUrl(product.image.url, 800)}
            alt={product.image.alt || product.name}
            fill
            priority={priority}
            sizes={SIZES}
            className={cn(
              "object-cover transition duration-700 ease-out group-hover:scale-[1.04]",
              product.hoverImage && "group-hover:opacity-0",
              out && "opacity-60 grayscale",
            )}
          />
        ) : (
          <ImagePlaceholder compact />
        )}
        {product.hoverImage && (
          <Image
            src={imageUrl(product.hoverImage.url, 800)}
            alt=""
            aria-hidden="true"
            fill
            sizes={SIZES}
            className={cn(
              "object-cover opacity-0 transition duration-700 ease-out group-hover:scale-[1.04] group-hover:opacity-100",
              out && "grayscale",
            )}
          />
        )}

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {pct !== null && (
            <span className="rounded-sm bg-brand px-1.5 py-0.5 font-heading text-[11px] font-bold uppercase tracking-wider text-ink">
              -{pct}%
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onWishlist}
          aria-pressed={isWished}
          aria-label={isWished ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-sm border border-line bg-ink/70 text-white backdrop-blur-sm transition-colors hover:border-brand hover:text-brand"
        >
          <Heart className={cn("size-4", isWished && "fill-brand text-brand")} />
        </button>

        <div className="absolute inset-x-0 bottom-0 z-10 p-3 md:translate-y-full md:opacity-0 md:transition md:duration-300 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100 md:group-hover:translate-y-0 md:group-hover:opacity-100">
          {toOrder ? (
            <Link
              href={`/products/${product.slug}`}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-sm bg-white font-heading text-xs font-semibold uppercase tracking-[0.14em] text-ink transition-colors hover:bg-brand"
            >
              <ShoppingBag className="size-4" />
              View and order
            </Link>
          ) : multi && !out ? (
            <Link
              href={`/products/${product.slug}`}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-sm bg-white font-heading text-xs font-semibold uppercase tracking-[0.14em] text-ink transition-colors hover:bg-brand"
            >
              <SlidersHorizontal className="size-4" />
              Choose options
            </Link>
          ) : (
            <button
              type="button"
              onClick={onAdd}
              disabled={out}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-sm bg-white font-heading text-xs font-semibold uppercase tracking-[0.14em] text-ink transition-colors hover:bg-brand disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-text-muted"
            >
              <ShoppingBag className="size-4" />
              {out ? "Out of stock" : "Add to cart"}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 pt-4">
        <p className="font-heading text-[11px] font-medium uppercase tracking-[0.18em] text-brand">
          {product.category.name}
          {product.brand && <span className="text-text-muted"> · {product.brand.name}</span>}
        </p>
        <h3 className="font-heading text-base font-semibold leading-snug tracking-tight">
          <Link
            href={`/products/${product.slug}`}
            className="line-clamp-2 after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-brand"
          >
            {product.name}
          </Link>
        </h3>
        {product.rating && product.rating.count > 0 && (
          <RatingStars value={product.rating.average} count={product.rating.count} size={12} />
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          {multi ? (
            <span className="inline-flex items-baseline gap-1.5">
              <span className="font-heading text-[10px] font-medium uppercase tracking-[0.16em] text-text-muted">From</span>
              <Price price={product.priceFrom ?? product.price} />
            </span>
          ) : (
            <Price price={product.price} compareAtPrice={product.compareAtPrice} />
          )}
          {toOrder ? (
            <span className="font-heading text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">{SUPPLIED_TO_ORDER}</span>
          ) : (
            <StockBadge stock={product.stock} lowStockThreshold={product.lowStockThreshold} hideInStock />
          )}
        </div>
      </div>
    </article>
  );
}
