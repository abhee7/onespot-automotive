"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, GitCompareArrows, Heart, Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { compareHref } from "@/components/compare/compare-query";
import { useCompareToggle } from "@/components/compare/use-compare-toggle";
import { useFooterVisible } from "@/components/compare/use-footer-visible";
import { Price } from "@/components/shared/price";
import { Button } from "@/components/ui/button";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { useHydrated } from "@/hooks/use-hydrated";
import { lineLimit, MAX_PER_LINE, useCart } from "@/lib/stores/cart";
import { useCompare } from "@/lib/stores/compare";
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

/** True once the element has scrolled out above the top of the screen. */
function useScrolledPast(ref: React.RefObject<HTMLElement | null>): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    // the margin counts "still below the screen" as visible, so a jump past it (an anchor, a restored scroll) is noticed too
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.bottom <= 0), { rootMargin: "0px 0px 100000px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref]);
  return past;
}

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
  const compare = useCompareToggle(product);
  const compareItems = useCompare((s) => s.items);
  const actionsRef = useRef<HTMLDivElement>(null);
  const scrolledPast = useScrolledPast(actionsRef);
  const footerVisible = useFooterVisible(scrolledPast);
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

  function onAdd() {
    if (addToCart() > 0) openCart(); // the drawer shows the new line, so no toast as well
  }

  const stepButton = "flex h-full w-11 items-center justify-center transition-colors hover:text-brand disabled:text-text-muted/50";
  const limited = purchase.toOrder || purchase.stock > MAX_PER_LINE;

  return (
    <div className="space-y-4">
      {confirmMotorcycle && !out && (
        <div className={cn("rounded-card border bg-surface p-4", confirmError ? "border-danger" : "border-line-strong")}>
          <label htmlFor={confirmId} className="flex cursor-pointer items-start gap-3 text-[0.9375rem] leading-relaxed">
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
              className="mt-0.5 size-5 shrink-0 scroll-mt-40 accent-brand"
            />
            <span>
              My motorcycle matches this listing: <strong className="font-semibold">{confirmMotorcycle}</strong>
            </span>
          </label>
          {confirmError && (
            <p id={`${confirmId}-error`} role="alert" className="mt-2 pl-8 text-sm text-danger">
              Confirm your motorcycle first, or message us if you are not sure.
            </p>
          )}
        </div>
      )}

      {out ? (
        <div ref={actionsRef} className="space-y-3">
          <WhatsAppButton
            message={whatsappMessage}
            productId={product.id}
            whatsappNumber={whatsappNumber}
            label="Ask about availability"
            variant="brand"
            size="xl"
            className="w-full"
          />
          <p className="text-sm leading-relaxed text-text-muted">
            This item is out of stock, so it cannot be ordered online right now. Ask us and we will check when we can supply it.
          </p>
        </div>
      ) : (
        <div ref={actionsRef} className="space-y-3">
          <div className="flex gap-3">
            <div role="group" aria-label="Quantity" className="inline-flex h-14 shrink-0 items-center rounded-lg border border-line-strong bg-surface">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
                className={cn(stepButton, "rounded-l-lg")}
              >
                <Minus className="size-4" aria-hidden="true" />
              </button>
              <output aria-live="polite" className="w-7 text-center font-heading text-base font-semibold tabular-nums">
                {quantity}
              </output>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(max, q + 1))}
                disabled={quantity >= max}
                aria-label="Increase quantity"
                className={cn(stepButton, "rounded-r-lg")}
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            </div>
            <Button type="button" variant="brand" size="xl" className="min-w-0 flex-1" onClick={onAdd}>
              <ShoppingBag data-icon="inline-start" />
              Add to cart
            </Button>
          </div>
          <Button
            type="button"
            variant="outline-light"
            size="xl"
            className="w-full"
            onClick={() => {
              if (addToCart() > 0) router.push("/checkout");
            }}
          >
            Buy now
          </Button>
          {limited && <p className="text-sm text-text-muted">Up to {MAX_PER_LINE} per order.</p>}
        </div>
      )}

      <div className={cn("grid gap-3", !out && "sm:grid-cols-[1.4fr_1fr_1fr]", "grid-cols-2")}>
        {!out && (
          <WhatsAppButton
            message={whatsappMessage}
            productId={product.id}
            whatsappNumber={whatsappNumber}
            label="Ask on WhatsApp"
            variant="surface"
            className="w-full max-sm:col-span-2"
          />
        )}
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-pressed={isWished}
          className={cn("w-full", isWished && "text-brand")}
          onClick={() => {
            const added = toggleWishlist(product);
            toast(added ? "Saved to wishlist" : "Removed from wishlist", { description: product.name });
          }}
        >
          <Heart data-icon="inline-start" className={cn(isWished && "fill-brand")} />
          {isWished ? "Saved" : "Wishlist"}
        </Button>
        <Button type="button" variant="outline" size="lg" aria-pressed={compare.active} className={cn("w-full", compare.active && "text-brand")} onClick={compare.onToggle}>
          {compare.active ? <Check data-icon="inline-start" /> : <GitCompareArrows data-icon="inline-start" />}
          {compare.active ? "Comparing" : "Compare"}
        </Button>
      </div>

      {compare.active && compareItems.length > 1 && (
        <Link
          href={compareHref(compareItems.map((i) => i.slug))}
          className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 transition-colors hover:text-brand"
        >
          Compare your {compareItems.length} selected products
        </Link>
      )}

      {/* Phones and tablets: the price and the main action stay in reach once the buttons above have scrolled away */}
      {scrolledPast &&
        !footerVisible &&
        createPortal(
          <div className="fixed inset-x-0 bottom-0 z-30 animate-rise border-t border-line-strong bg-ink-2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
            <div className="container-x flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.8125rem] text-text-muted">{purchase.variantTitle ? `${product.name} · ${purchase.variantTitle}` : product.name}</p>
                <Price price={purchase.price} compareAtPrice={purchase.compareAtPrice} />
              </div>
              {out ? (
                <WhatsAppButton
                  message={whatsappMessage}
                  productId={product.id}
                  whatsappNumber={whatsappNumber}
                  label="Ask on WhatsApp"
                  variant="brand"
                />
              ) : (
                <Button type="button" variant="brand" size="lg" onClick={onAdd}>
                  <ShoppingBag data-icon="inline-start" />
                  Add to cart
                </Button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}