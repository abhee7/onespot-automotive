"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR, imageUrl } from "@/lib/format";
import { cartCount, cartSubtotal, lineKey, useCart, variantLabel } from "@/lib/stores/cart";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";

type CartDrawerProps = { freeShippingThreshold: number; shippingFlatFee: number };

export function CartDrawer({ freeShippingThreshold, shippingFlatFee }: CartDrawerProps) {
  const hydrated = useHydrated();
  const isOpen = useCart((s) => s.isOpen);
  const setOpen = useCart((s) => s.setOpen);
  const storedLines = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const remove = useCart((s) => s.remove);

  const lines = hydrated ? storedLines : [];
  const count = cartCount(lines);
  const subtotal = cartSubtotal(lines);
  const remaining = Math.max(0, freeShippingThreshold - subtotal);
  const progress = Math.min(100, (subtotal / freeShippingThreshold) * 100);

  return (
    <Sheet open={isOpen} onOpenChange={setOpen}>
      <SheetContent side="right" className="gap-0 border-line bg-ink p-0 sm:max-w-md">
        <SheetHeader className="border-b border-line p-5">
          <SheetTitle>Your cart{count > 0 && ` (${count})`}</SheetTitle>
          <SheetDescription className="sr-only">Review the items in your cart</SheetDescription>
        </SheetHeader>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <ShoppingBag className="size-10 text-text-muted" strokeWidth={1.25} aria-hidden="true" />
            <div>
              <p className="font-heading text-lg font-semibold uppercase">Your cart is empty</p>
              <p className="mt-1 text-sm text-text-muted">Gear up — explore the collection.</p>
            </div>
            <Button asChild variant="brand" size="lg" onClick={() => setOpen(false)}>
              <Link href="/shop">Shop the collection</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="border-b border-line px-5 py-4">
              <p className="text-xs text-text-muted">
                {remaining > 0 ? (
                  <>
                    Add <span className="font-semibold text-white">{formatINR(remaining)}</span> more for free shipping
                    <span className="text-text-muted"> (otherwise {formatINR(shippingFlatFee)})</span>
                  </>
                ) : (
                  <span className="font-semibold text-white">You&apos;ve unlocked free shipping</span>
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
            </div>

            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {lines.map((l) => (
                <li key={lineKey(l)} className="flex gap-4 py-5">
                  <Link
                    href={`/products/${l.slug}`}
                    onClick={() => setOpen(false)}
                    className="relative size-20 shrink-0 overflow-hidden rounded-sm border border-line bg-surface"
                  >
                    {l.image && <Image src={imageUrl(l.image, 200)} alt={l.name} fill sizes="80px" className="object-cover" />}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/products/${l.slug}`}
                        onClick={() => setOpen(false)}
                        className="line-clamp-2 font-heading text-sm font-semibold leading-snug hover:text-brand"
                      >
                        {l.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => remove(lineKey(l))}
                        aria-label={`Remove ${l.name} from cart`}
                        className="-mr-1 p-1 text-text-muted transition-colors hover:text-danger"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    {variantLabel(l.variantTitle) && <p className="mt-0.5 text-xs text-white/80">{variantLabel(l.variantTitle)}</p>}
                    <p className="mt-0.5 text-xs text-text-muted">{formatINR(l.price)}</p>
                    {l.toOrder && <p className="mt-1 text-xs text-text-muted">{SUPPLIED_TO_ORDER}</p>}
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="inline-flex items-center rounded-sm border border-line" role="group" aria-label={`Quantity for ${l.name}`}>
                        <button
                          type="button"
                          onClick={() => setQuantity(lineKey(l), l.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="flex size-8 items-center justify-center text-text-muted hover:text-white"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">
                          {l.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(lineKey(l), l.quantity + 1)}
                          disabled={l.quantity >= l.maxQuantity}
                          aria-label="Increase quantity"
                          className="flex size-8 items-center justify-center text-text-muted hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <p className="font-heading text-sm font-semibold tabular-nums">{formatINR(l.price * l.quantity)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <SheetFooter className="gap-3 border-t border-line bg-surface p-5">
              <div className="flex items-baseline justify-between">
                <span className="font-heading text-xs font-semibold uppercase tracking-[0.18em] text-text-muted">Subtotal</span>
                <span className="font-heading text-xl font-bold tabular-nums">{formatINR(subtotal)}</span>
              </div>
              <p className="text-xs text-text-muted">Shipping and totals are confirmed at checkout. Demo mode — no payment is taken.</p>
              <div className="grid grid-cols-2 gap-3">
                <Button asChild variant="outline" size="lg" onClick={() => setOpen(false)}>
                  <Link href="/cart">View cart</Link>
                </Button>
                <Button asChild variant="brand" size="lg" onClick={() => setOpen(false)}>
                  <Link href="/checkout">Checkout</Link>
                </Button>
              </div>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
