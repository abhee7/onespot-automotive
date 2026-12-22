"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR, imageUrl } from "@/lib/format";
import { cartCount, cartSubtotal, lineKey, useCart, variantLabel } from "@/lib/stores/cart";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { LineFitStatus } from "./line-fit-status";
import { useCartValidation } from "./use-cart-validation";
import { freeShippingProgress, shippingFor } from "@/lib/shipping";

type Props = { freeShippingThreshold: number; shippingFlatFee: number };

export function CartView({ freeShippingThreshold, shippingFlatFee }: Props) {
  const hydrated = useHydrated();
  const stored = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const remove = useCart((s) => s.remove);
  const clear = useCart((s) => s.clear);
  const fit = useCartValidation(hydrated);

  if (!hydrated) {
    return (
      <div className="grid gap-10 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const lines = stored;
  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line px-6 py-24 text-center">
        <ShoppingBag className="mb-5 size-10 text-text-muted" strokeWidth={1.25} aria-hidden="true" />
        <h2 className="font-heading text-2xl font-semibold uppercase tracking-tight">Your cart is empty</h2>
        <p className="mt-2 max-w-sm text-sm text-text-muted">Gear up. Explore the collection and add what you need.</p>
        <Button asChild variant="brand" size="xl" className="mt-8">
          <Link href="/shop">Shop the collection</Link>
        </Button>
      </div>
    );
  }

  const subtotal = cartSubtotal(lines);
  const count = cartCount(lines);
  const shipping = shippingFor(subtotal, { shippingFlatFee, freeShippingThreshold });
  const total = subtotal + shipping;
  const { remaining, progress } = freeShippingProgress(subtotal, freeShippingThreshold);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_24rem] xl:grid-cols-[1fr_26rem] xl:gap-16">
      <div>
        <div className="hidden grid-cols-[1fr_7rem_8rem_7rem] gap-4 border-b border-line pb-3 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted md:grid">
          <span>Product</span>
          <span>Price</span>
          <span>Quantity</span>
          <span className="text-right">Total</span>
        </div>
        <ul className="divide-y divide-line">
          {lines.map((l) => (
            <li key={lineKey(l)} className="grid grid-cols-2 items-center gap-x-4 gap-y-4 py-6 md:grid-cols-[1fr_7rem_8rem_7rem]">
              <div className="col-span-2 flex gap-4 md:col-span-1">
                <Link
                  href={`/products/${l.slug}`}
                  className="relative size-20 shrink-0 overflow-hidden rounded-sm border border-line bg-surface md:size-24"
                  aria-hidden="true"
                  tabIndex={-1}
                >
                  {l.image && <Image src={imageUrl(l.image, 240)} alt="" fill sizes="96px" className="object-cover" />}
                </Link>
                <div className="min-w-0">
                  <Link href={`/products/${l.slug}`} className="font-heading text-base font-semibold leading-snug transition-colors hover:text-brand">
                    {l.name}
                  </Link>
                  {variantLabel(l.variantTitle) && <p className="mt-1 text-sm text-white/80">{variantLabel(l.variantTitle)}</p>}
                  <p className="mt-1 text-xs text-text-muted">SKU {l.sku}</p>
                  {l.toOrder && <p className="mt-1 text-xs text-text-muted">{SUPPLIED_TO_ORDER}</p>}
                  <LineFitStatus info={fit?.get(lineKey(l))} />
                  <p className="mt-1 text-sm tabular-nums md:hidden">{formatINR(l.price)}</p>
                  <button
                    type="button"
                    onClick={() => {
                      remove(lineKey(l));
                      toast("Removed from cart", { description: l.name });
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs text-text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Remove<span className="sr-only"> {l.name}</span>
                  </button>
                </div>
              </div>
              <p className="hidden text-sm tabular-nums md:block">{formatINR(l.price)}</p>
              <div role="group" aria-label={`Quantity for ${l.name}`} className="inline-flex h-10 w-fit items-center rounded-md border border-line">
                <button
                  type="button"
                  onClick={() => setQuantity(lineKey(l), l.quantity - 1)}
                  aria-label={`Decrease quantity of ${l.name}`}
                  className="flex size-10 items-center justify-center transition-colors hover:text-brand"
                >
                  <Minus className="size-4" />
                </button>
                <output className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                  {l.quantity}
                </output>
                <button
                  type="button"
                  onClick={() => setQuantity(lineKey(l), l.quantity + 1)}
                  disabled={l.quantity >= l.maxQuantity}
                  aria-label={`Increase quantity of ${l.name}`}
                  className="flex size-10 items-center justify-center transition-colors hover:text-brand disabled:opacity-40"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <p className="text-right font-heading text-base font-semibold tabular-nums">{formatINR(l.price * l.quantity)}</p>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <Button asChild variant="outline" size="lg" className="rounded-md border-line">
            <Link href="/shop">Continue shopping</Link>
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="text-xs text-text-muted underline-offset-4 transition-colors hover:text-danger hover:underline"
              >
                Clear cart
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-md border border-line bg-ink">
              <AlertDialogHeader>
                <AlertDialogTitle>Clear your cart?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes all {count} {count === 1 ? "item" : "items"} from your cart.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep items</AlertDialogCancel>
                <AlertDialogAction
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
      </div>

      <aside aria-label="Order summary" className="h-fit rounded-md border border-line bg-surface p-6 lg:sticky lg:top-28">
        <h2 className="font-heading text-sm font-semibold uppercase tracking-[0.18em]">Order summary</h2>

        <div className="mt-5">
          <p className="text-xs text-text-muted">
            {remaining > 0 ? (
              <>
                Add <span className="font-semibold text-white">{formatINR(remaining)}</span> more for free shipping
              </>
            ) : (
              <span className="font-semibold text-white">You have unlocked free shipping</span>
            )}
          </p>
          <div
            className="mt-2 h-1 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-label="Progress to free shipping"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
          >
            <div className="h-full bg-brand transition-[width] duration-500" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-[11px] text-text-muted">
            {freeShippingThreshold > 0 ? `Free shipping over ${formatINR(freeShippingThreshold)}` : "Free shipping on every order"}
          </p>
        </div>

        <dl className="mt-6 space-y-3 border-t border-line pt-6 text-sm">
          <div className="flex justify-between">
            <dt className="text-text-muted">Subtotal ({count})</dt>
            <dd className="tabular-nums">{formatINR(subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-muted">Shipping (estimate)</dt>
            <dd className="tabular-nums">{shipping === 0 ? "Free" : formatINR(shipping)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-4 font-heading text-lg font-bold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatINR(total)}</dd>
          </div>
        </dl>

        <Button asChild variant="brand" size="xl" className="mt-6 w-full">
          <Link href="/checkout">
            Proceed to checkout <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        <p className="mt-4 text-center text-[11px] text-text-muted">No online payment is taken.</p>
      </aside>
    </div>
  );
}
