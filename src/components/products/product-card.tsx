"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Bike, Check, GitCompareArrows, Heart, ShoppingBag, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useCompareToggle } from "@/components/compare/use-compare-toggle";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { Price } from "@/components/shared/price";
import { RatingStars } from "@/components/shared/rating-stars";
import { StockBadge } from "@/components/shared/stock-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { discountPercent, imageUrl } from "@/lib/format";
import { useCart } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types";

const SIZES = "(min-width: 1440px) 330px, (min-width: 1280px) 24vw, (min-width: 768px) 32vw, 48vw";

// quick crossfade to the second photo, slow zoom
const PHOTO = "object-contain mix-blend-multiply transition-[opacity,scale] [transition-duration:250ms,700ms] ease-out-expo group-hover:scale-[1.04]";

type ProductCardProps = {
  product: ProductCardDTO;
  priority?: boolean;
  /**
   * Compatibility line from the caller's own fitment data, e.g. "Listed for Duke 390 (2018)". Shown word for word in a
   * neutral style: only write "Fits" or "Confirmed" when that fitment is verified.
   */
  fitNote?: string;
};

export function ProductCard({ product, priority = false, fitNote }: ProductCardProps) {
  const hydrated = useHydrated();
  const wishlisted = useWishlist((s) => s.items.some((i) => i.id === product.id));
  const toggleWishlist = useWishlist((s) => s.toggle);
  const addToCart = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);
  const compare = useCompareToggle(product);
  const [imageFailed, setImageFailed] = useState(false);

  const multi = (product.variantCount ?? 0) > 1;
  // ECU / FuelX listings are ordered from the product page, where the customer confirms the motorcycle
  const toOrder = product.toOrder === true;
  const out = product.stock <= 0 && !toOrder;
  // a product with options shows "From ₹x" without an original price, so it gets no percentage either
  const pct = multi ? null : discountPercent(product.price, product.compareAtPrice);
  const isWished = hydrated && wishlisted;
  const href = `/products/${product.slug}`;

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
    openCart(); // the drawer shows the new line, so no toast as well
  }

  const actionClass = cn(
    buttonVariants({ variant: "surface", size: "lg" }),
    "relative z-10 w-full gap-1.5 px-2 text-[0.8125rem] sm:gap-2 sm:text-sm",
  );
  const linkAction = toOrder
    ? { label: "View and order", Icon: ShoppingBag }
    : out
      ? { label: "View details", Icon: ArrowRight }
      : multi
        ? { label: "Choose options", Icon: SlidersHorizontal }
        : null;

  return (
    <article className="group card-surface card-link relative flex h-full flex-col overflow-hidden">
      {/* The buttons sit beside the photo box, not in it: its own stacking context would leave them under the card's link. */}
      <div className="relative">
        {/* Most product photos are cut-outs on white, many of them wide: show the whole part on the light backdrop. */}
        <div className="relative isolate aspect-square overflow-hidden bg-(--plinth)">
          {product.image && !imageFailed ? (
            <Image
              src={imageUrl(product.image.url, 800)}
              alt={product.image.alt || product.name}
              fill
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : undefined}
              sizes={SIZES}
              onError={() => setImageFailed(true)}
              className={cn(
                PHOTO,
                product.hoverImage && "group-hover:opacity-0",
              )}
            />
          ) : (
            <ImagePlaceholder compact />
          )}
          {product.hoverImage && !imageFailed && (
            <Image
              src={imageUrl(product.hoverImage.url, 800)}
              alt=""
              aria-hidden="true"
              fill
              sizes={SIZES}
              // display: none on touch screens, so phones never download a photo they cannot show
              className={cn(PHOTO, "hidden opacity-0 group-hover:opacity-100 [@media(hover:hover)]:block")}
            />
          )}

          {pct !== null && pct > 0 && (
            <Badge variant="brand" className="pointer-events-none absolute left-2.5 top-2.5 tabular-nums sm:left-3 sm:top-3">
              <span className="sr-only">Discount: </span>
              {pct}% off
            </Badge>
          )}
        </div>

        {/* 44px touch targets around smaller discs, so they cover as little of the photo as possible */}
        <button
          type="button"
          onClick={onWishlist}
          aria-pressed={isWished}
          aria-label={`Save ${product.name} to wishlist`}
          className="group/wish absolute right-0.5 top-0.5 z-10 flex size-11 items-center justify-center rounded-full sm:right-1.5 sm:top-1.5"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-ink/85 text-white transition-colors group-hover/wish:bg-ink group-hover/wish:text-brand sm:size-9">
            <Heart className={cn("size-4 sm:size-[18px]", isWished && "fill-brand text-brand")} aria-hidden="true" />
          </span>
        </button>

        {/* Quiet until the card is hovered or focused; always there on touch screens and once selected. */}
        <button
          type="button"
          onClick={compare.onToggle}
          aria-pressed={compare.active}
          aria-label={`Compare ${product.name}`}
          className={cn(
            "group/cmp absolute bottom-0.5 right-0.5 z-10 flex h-11 min-w-11 items-center justify-center rounded-full transition-opacity sm:bottom-1.5 sm:right-2",
            !compare.active && "[@media(hover:hover)]:[article:not(:hover):not(:focus-within)_&]:opacity-0",
          )}
        >
          <span
            className={cn(
              "flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-full font-heading text-[0.8125rem] font-medium transition-colors group-hover/cmp:bg-ink group-hover/cmp:text-brand sm:h-9 sm:px-3",
              compare.active ? "bg-ink text-brand" : "bg-ink/85 text-white",
            )}
          >
            {compare.active ? <Check className="size-4" aria-hidden="true" /> : <GitCompareArrows className="size-4" aria-hidden="true" />}
            <span className="hidden sm:inline">{compare.active ? "Comparing" : "Compare"}</span>
          </span>
        </button>
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <p className="truncate text-[0.8125rem] leading-5 text-text-muted">{product.brand?.name ?? product.category.name}</p>
        <h3 className="mt-1 font-heading text-[0.9375rem] font-medium leading-snug tracking-[-0.01em] sm:text-base">
          <Link
            href={href}
            title={product.name}
            className="line-clamp-3 outline-none transition-colors after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand sm:line-clamp-2"
          >
            {product.name}
          </Link>
        </h3>
        {fitNote && (
          <p className="mt-2 flex items-start gap-1.5 text-[0.8125rem] leading-5 text-text-muted">
            <Bike className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{fitNote}</span>
          </p>
        )}
        {product.rating && product.rating.count > 0 && (
          <RatingStars value={product.rating.average} count={product.rating.count} size={13} className="mt-2" />
        )}

        <div className="mt-auto pt-3">
          {multi ? (
            <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-[0.8125rem] text-text-muted">From</span>
              <Price price={product.priceFrom ?? product.price} />
            </span>
          ) : (
            <Price price={product.price} compareAtPrice={product.compareAtPrice} />
          )}
          <p className="mt-1.5 flex min-h-5 items-center">
            {toOrder ? (
              <span className="font-heading text-[0.8125rem] font-medium text-text-muted">{SUPPLIED_TO_ORDER}</span>
            ) : (
              <StockBadge stock={product.stock} lowStockThreshold={product.lowStockThreshold} />
            )}
          </p>
          <div className="mt-3 sm:mt-4">
            {linkAction ? (
              <Link href={href} data-slot="button" data-variant="surface" data-size="lg" className={actionClass}>
                <linkAction.Icon className="hidden sm:block" aria-hidden="true" />
                {linkAction.label}
                <span className="sr-only">: {product.name}</span>
              </Link>
            ) : (
              <button type="button" onClick={onAdd} data-slot="button" data-variant="surface" data-size="lg" className={actionClass}>
                <ShoppingBag className="hidden sm:block" aria-hidden="true" />
                Add to cart
                <span className="sr-only">: {product.name}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
