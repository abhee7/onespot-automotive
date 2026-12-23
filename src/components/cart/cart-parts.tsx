"use client";

import Image from "next/image";
import { Minus, Plus, Truck } from "lucide-react";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { formatINR, imageUrl } from "@/lib/format";
import { freeShippingProgress } from "@/lib/shipping";
import { cn } from "@/lib/utils";

/** Product photo of a cart line, on the same light plinth as the product cards. Give it a size with className. */
export function LineThumb({ src, sizes, className }: { src: string | null; sizes: string; className?: string }) {
  return (
    <span className={cn("relative isolate block shrink-0 overflow-hidden rounded-lg", src ? "bg-(--plinth)" : "bg-surface-2", className)}>
      {src ? (
        <Image src={imageUrl(src, 320)} alt="" fill loading="eager" sizes={sizes} className="object-contain mix-blend-multiply" />
      ) : (
        <ImagePlaceholder compact label="No photo" className="gap-1 px-1" />
      )}
    </span>
  );
}

/** Minus / number / plus. At 1 the minus button removes the line, as the cart store does. */
export function QuantityStepper({
  name,
  quantity,
  max,
  onChange,
  className,
}: {
  name: string;
  quantity: number;
  max: number;
  onChange: (quantity: number) => void;
  className?: string;
}) {
  const button =
    "flex size-11 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-2 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div role="group" aria-label={`Quantity for ${name}`} className={cn("inline-flex w-fit items-center rounded-lg border border-line-strong bg-ink", className)}>
      <button type="button" onClick={() => onChange(quantity - 1)} aria-label={`Decrease quantity of ${name}`} className={button}>
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <output className="w-7 text-center text-[0.9375rem] font-medium tabular-nums" aria-live="polite">
        {quantity}
      </output>
      <button type="button" onClick={() => onChange(quantity + 1)} disabled={quantity >= max} aria-label={`Increase quantity of ${name}`} className={button}>
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/** How far the cart is from free shipping, from the shop's own shipping settings. */
export function FreeShippingMeter({
  subtotal,
  freeShippingThreshold,
  shippingFlatFee,
}: {
  subtotal: number;
  freeShippingThreshold: number;
  shippingFlatFee: number;
}) {
  const { remaining, progress } = freeShippingProgress(subtotal, freeShippingThreshold);
  return (
    <div>
      <p className="flex items-start gap-2.5 text-sm text-text-muted">
        <Truck className={cn("mt-0.5 size-4 shrink-0", remaining > 0 ? "text-text-muted" : "text-brand")} strokeWidth={1.75} aria-hidden="true" />
        {remaining > 0 ? (
          <span>
            Add <span className="font-medium tabular-nums text-white">{formatINR(remaining)}</span> more for free shipping (otherwise {formatINR(shippingFlatFee)})
          </span>
        ) : (
          <span className="font-medium text-white">
            {freeShippingThreshold > 0 ? "You have unlocked free shipping" : "Free shipping on every order"}
          </span>
        )}
      </p>
      <div
        className="mt-3 h-1 overflow-hidden rounded-full bg-line-strong"
        role="progressbar"
        aria-label="Progress to free shipping"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <div
          className="h-full w-full origin-left rounded-full bg-brand transition-transform duration-500 ease-out-expo"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </div>
    </div>
  );
}
