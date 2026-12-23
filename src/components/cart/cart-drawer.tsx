"use client";

import Link from "next/link";
import { ArrowRight, ShoppingBag, Trash2, X } from "lucide-react";
import { useReturnFocus } from "@/components/shared/use-return-focus";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR } from "@/lib/format";
import { cartCount, cartSubtotal, lineKey, useCart, variantLabel } from "@/lib/stores/cart";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { FreeShippingMeter, LineThumb, QuantityStepper } from "./cart-parts";
import { LineFitStatus } from "./line-fit-status";
import { useCartValidation } from "./use-cart-validation";

type CartDrawerProps = { freeShippingThreshold: number; shippingFlatFee: number };

export function CartDrawer(props: CartDrawerProps) {
  const isOpen = useCart((s) => s.isOpen);
  const setOpen = useCart((s) => s.setOpen);
  const returnFocus = useReturnFocus();

  return (
    <Sheet open={isOpen} onOpenChange={setOpen}>
      <SheetContent
        {...returnFocus}
        side="right"
        showCloseButton={false}
        className="gap-0 border-line bg-ink p-0 shadow-lift ease-out-expo data-open:duration-300 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        {/* mounted only while open, so each opening checks the cart against the shop once */}
        <DrawerBody {...props} close={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

function DrawerBody({ freeShippingThreshold, shippingFlatFee, close }: CartDrawerProps & { close: () => void }) {
  const hydrated = useHydrated();
  const storedLines = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const remove = useCart((s) => s.remove);
  const fit = useCartValidation(hydrated);

  const lines = hydrated ? storedLines : [];
  const count = cartCount(lines);
  const subtotal = cartSubtotal(lines);

  return (
    <>
      <SheetHeader className="flex-row items-center justify-between gap-4 border-b border-line py-2.5 pl-5 pr-2.5 sm:pl-6">
        <SheetTitle className="text-lg normal-case tracking-tight">
          Your cart{count > 0 && <span className="tabular-nums text-text-muted"> ({count})</span>}
        </SheetTitle>
        <SheetDescription className="sr-only">Review the items in your cart</SheetDescription>
        <SheetClose asChild>
          <Button variant="ghost" size="icon-touch" aria-label="Close cart">
            <X aria-hidden="true" />
          </Button>
        </SheetClose>
      </SheetHeader>

      {lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <ShoppingBag className="size-9 text-brand" strokeWidth={1.25} aria-hidden="true" />
          <p className="type-h3 mt-5">Your cart is empty</p>
          <p className="mt-2 max-w-xs text-[0.9375rem] leading-relaxed text-text-muted">
            Browse the shop, or start from your motorcycle to see the parts listed for it.
          </p>
          <div className="mt-8 flex w-full max-w-60 flex-col gap-3">
            <Button asChild variant="brand" size="lg" onClick={close}>
              <Link href="/shop">Shop the collection</Link>
            </Button>
            <Button asChild variant="outline-light" size="lg" onClick={close}>
              <Link href="/shop-by-bike">Shop by bike</Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <ul className="flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5 sm:px-6">
            {lines.map((l) => (
              <li key={lineKey(l)} className="flex gap-4 py-5">
                <Link href={`/products/${l.slug}`} onClick={close} aria-hidden="true" tabIndex={-1} className="h-fit">
                  <LineThumb src={l.image} sizes="88px" className="size-22" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/products/${l.slug}`}
                      onClick={close}
                      className="min-w-0 break-words font-heading text-[0.9375rem] font-medium leading-snug transition-colors hover:text-brand"
                    >
                      {l.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => remove(lineKey(l))}
                      aria-label={`Remove ${l.name} from cart`}
                      className="-mr-3 -mt-3 flex size-11 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  {variantLabel(l.variantTitle) && <p className="mt-0.5 text-sm text-white/85">{variantLabel(l.variantTitle)}</p>}
                  {l.toOrder && <p className="mt-0.5 text-[0.8125rem] text-text-muted">{SUPPLIED_TO_ORDER}</p>}
                  <LineFitStatus info={fit?.get(lineKey(l))} />
                  <div className="mt-auto flex items-center justify-between gap-3 pt-3.5">
                    <QuantityStepper name={l.name} quantity={l.quantity} max={l.maxQuantity} onChange={(q) => setQuantity(lineKey(l), q)} />
                    <p className="text-right">
                      <span className="block font-heading text-base font-semibold tabular-nums">{formatINR(l.price * l.quantity)}</span>
                      {l.quantity > 1 && <span className="block text-[0.8125rem] tabular-nums text-text-muted">{formatINR(l.price)} each</span>}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <SheetFooter className="gap-0 border-t border-line bg-ink-2 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-6">
            <FreeShippingMeter subtotal={subtotal} freeShippingThreshold={freeShippingThreshold} shippingFlatFee={shippingFlatFee} />
            <div className="mt-5 flex items-baseline justify-between">
              <span className="text-[0.9375rem] text-text-muted">Subtotal</span>
              <span className="font-heading text-2xl font-semibold tabular-nums tracking-tight">{formatINR(subtotal)}</span>
            </div>
            <p className="mt-1 text-[0.8125rem] leading-5 text-text-muted">Shipping and totals are confirmed at checkout. No online payment is taken.</p>
            <Button asChild variant="brand" size="xl" className="mt-4 w-full" onClick={close}>
              <Link href="/checkout">
                Checkout <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild variant="ghost" size="lg" className="mt-1.5 w-full" onClick={close}>
              <Link href="/cart">View cart</Link>
            </Button>
          </SheetFooter>
        </>
      )}
    </>
  );
}
