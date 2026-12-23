"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR } from "@/lib/format";
import { cartCount, cartSubtotal, lineKey, useCart, variantLabel } from "@/lib/stores/cart";
import { useWishlist } from "@/lib/stores/wishlist";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { shippingFor } from "@/lib/shipping";
import { FreeShippingMeter, LineThumb, QuantityStepper } from "./cart-parts";
import { LineFitStatus } from "./line-fit-status";
import { useCartValidation } from "./use-cart-validation";

type Props = { freeShippingThreshold: number; shippingFlatFee: number };

const LAYOUT = "grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_26rem] xl:gap-14";

export function CartView({ freeShippingThreshold, shippingFlatFee }: Props) {
  const hydrated = useHydrated();
  const stored = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const remove = useCart((s) => s.remove);
  const clear = useCart((s) => s.clear);
  const saved = useWishlist((s) => s.items.length);
  const fit = useCartValidation(hydrated);

  if (!hydrated) {
    return (
      <div role="status" aria-label="Loading your cart" className={LAYOUT}>
        <div className="space-y-4">
          <div className="skeleton h-6 w-24" />
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="skeleton h-48 w-full rounded-card" />
          ))}
        </div>
        <div className="skeleton h-96 w-full rounded-panel" />
      </div>
    );
  }

  const lines = stored;
  if (lines.length === 0) {
    return (
      <EmptyState
        as="h2"
        icon={ShoppingBag}
        title="Your cart is empty"
        description="Browse the shop, or start from your motorcycle to see the parts listed for it."
        action={{ href: "/shop", label: "Shop the collection" }}
      >
        <Button asChild variant="outline-light" size="lg">
          <Link href="/shop-by-bike">Shop by bike</Link>
        </Button>
        {saved > 0 && (
          <p className="w-full pt-3 text-sm text-text-muted">
            You have {saved} saved {saved === 1 ? "item" : "items"} in your{" "}
            <Link href="/wishlist" className="text-white underline underline-offset-4 transition-colors hover:text-brand">
              wishlist
            </Link>
            .
          </p>
        )}
      </EmptyState>
    );
  }

  const subtotal = cartSubtotal(lines);
  const count = cartCount(lines);
  const shipping = shippingFor(subtotal, { shippingFlatFee, freeShippingThreshold });
  const total = subtotal + shipping;

  return (
    <div className={LAYOUT}>
      <div className="min-w-0">
        <div className="flex min-h-11 items-center justify-between gap-4">
          <h2 className="type-h4">
            {count} {count === 1 ? "item" : "items"}
          </h2>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="min-h-11 rounded-sm text-sm text-text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
              >
                Clear cart
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="border border-line bg-surface p-6">
              <AlertDialogHeader>
                <AlertDialogTitle className="type-h4">Clear your cart?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes all {count} {count === 1 ? "item" : "items"} from your cart.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="-mx-6 -mb-6 bg-transparent px-6">
                <AlertDialogCancel size="lg">Keep items</AlertDialogCancel>
                <AlertDialogAction
                  size="lg"
                  onClick={() => {
                    clear();
                    toast("Cart cleared");
                  }}
                >
                  Clear cart
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <ul className="mt-3 space-y-4">
          {lines.map((l) => {
            const variant = variantLabel(l.variantTitle);
            return (
              <li key={lineKey(l)} className="card-surface grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 p-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-x-6 sm:p-5">
                <Link href={`/products/${l.slug}`} aria-hidden="true" tabIndex={-1} className="group h-fit sm:row-span-2">
                  <LineThumb src={l.image} sizes="(min-width: 640px) 144px, 88px" className="size-22 sm:size-36" />
                </Link>

                <div className="min-w-0 sm:flex sm:justify-between sm:gap-8">
                  <div className="min-w-0">
                    <h3 className="type-h4 break-words">
                      <Link href={`/products/${l.slug}`} className="transition-colors hover:text-brand">
                        {l.name}
                      </Link>
                    </h3>
                    {variant && <p className="mt-1 text-[0.9375rem] text-white/85">{variant}</p>}
                    <p className="mt-1 break-words text-[0.8125rem] text-text-muted">
                      SKU {l.sku}
                      {l.toOrder && ` · ${SUPPLIED_TO_ORDER}`}
                    </p>
                    <LineFitStatus info={fit?.get(lineKey(l))} />
                  </div>
                  <LinePrice className="hidden shrink-0 text-right sm:block" price={l.price} quantity={l.quantity} />
                </div>

                <div className="col-span-2 mt-4 flex items-center justify-between gap-4 border-t border-line pt-4 sm:col-span-1 sm:mt-5 sm:self-end">
                  <div className="flex items-center gap-1 sm:gap-3">
                    <QuantityStepper name={l.name} quantity={l.quantity} max={l.maxQuantity} onChange={(q) => setQuantity(lineKey(l), q)} />
                    <button
                      type="button"
                      onClick={() => {
                        remove(lineKey(l));
                        toast("Removed from cart", { description: l.name });
                      }}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 text-sm text-text-muted transition-colors hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      <span className="sr-only sm:not-sr-only">Remove</span>
                      <span className="sr-only"> {l.name}</span>
                    </button>
                  </div>
                  <LinePrice className="text-right sm:hidden" price={l.price} quantity={l.quantity} />
                </div>
              </li>
            );
          })}
        </ul>

        <Link
          href="/shop"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg font-heading text-[0.9375rem] font-medium text-white underline-offset-[6px] transition-colors hover:text-brand hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Continue shopping
        </Link>
      </div>

      <aside aria-label="Order summary" className="h-fit rounded-panel border border-line bg-surface p-6 shadow-card sm:p-7 lg:sticky lg:top-28">
        <h2 className="type-h3">Order summary</h2>

        <div className="mt-6">
          <FreeShippingMeter subtotal={subtotal} freeShippingThreshold={freeShippingThreshold} shippingFlatFee={shippingFlatFee} />
          {freeShippingThreshold > 0 && (
            <p className="mt-2.5 text-[0.8125rem] text-text-muted">Free shipping over {formatINR(freeShippingThreshold)}</p>
          )}
        </div>

        <dl className="mt-6 space-y-3 border-t border-line pt-6 text-[0.9375rem]">
          <div className="flex justify-between gap-4">
            <dt className="text-text-muted">
              Subtotal ({count} {count === 1 ? "item" : "items"})
            </dt>
            <dd className="tabular-nums">{formatINR(subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-text-muted">Shipping (estimate)</dt>
            <dd className="tabular-nums">{shipping === 0 ? "Free" : formatINR(shipping)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 border-t border-line pt-5 font-heading font-semibold">
            <dt className="text-base">Total</dt>
            <dd className="text-2xl tabular-nums tracking-tight">{formatINR(total)}</dd>
          </div>
        </dl>

        <Button asChild variant="brand" size="xl" className="mt-6 hidden w-full lg:inline-flex">
          <Link href="/checkout">
            Proceed to checkout <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        <p className="mt-4 text-sm text-text-muted lg:text-center">No online payment is taken.</p>
      </aside>

      {/* Phones and tablets: stays at the bottom of the screen while the cart is in view, then settles under the summary */}
      <div className="sticky bottom-0 z-30 -mx-5 -mt-4 flex items-center justify-between gap-5 border-t border-line bg-ink/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:-mx-8 sm:px-8 lg:hidden">
        <p>
          <span className="block text-[0.8125rem] leading-5 text-text-muted">Total</span>
          <span className="block font-heading text-lg font-semibold leading-6 tabular-nums">{formatINR(total)}</span>
        </p>
        <Button asChild variant="brand" size="xl" className="min-w-0 flex-1 sm:max-w-xs">
          <Link href="/checkout">
            Checkout <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function LinePrice({ price, quantity, className }: { price: number; quantity: number; className?: string }) {
  return (
    <p className={className}>
      <span className="block font-heading text-lg font-semibold tabular-nums tracking-tight">{formatINR(price * quantity)}</span>
      {quantity > 1 && <span className="block text-[0.8125rem] tabular-nums text-text-muted">{formatINR(price)} each</span>}
    </p>
  );
}
