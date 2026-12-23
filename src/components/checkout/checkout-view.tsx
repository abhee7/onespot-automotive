"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Info, Loader2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { placeOrderAction, type PlacedOrder } from "@/actions/storefront";
import { Field, describedBy, inputClass, selectTriggerClass, textareaClass } from "@/components/contact/field";
import { LineFitStatus } from "@/components/cart/line-fit-status";
import { useCartValidation } from "@/components/cart/use-cart-validation";
import { CONSUMER_RIGHTS_STATEMENT, DAMAGE_REPORT_HOURS, NO_RETURNS_PATH, ORDER_SUPPORT_PATH } from "@/content/policies";
import { needsFitmentConfirmation } from "@/lib/policy/fitment";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR, imageUrl } from "@/lib/format";
import { cartCount, cartSubtotal, lineKey, useCart, variantLabel } from "@/lib/stores/cart";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { checkoutSchema, INDIAN_STATES } from "@/validations/storefront";
import { shippingFor } from "@/lib/shipping";

type In = z.input<typeof checkoutSchema>;
type Out = z.output<typeof checkoutSchema>;

type Props = { freeShippingThreshold: number; shippingFlatFee: number; demo: boolean };

function CheckoutNote({ demo }: { demo: boolean }) {
  return (
    <div role="note" className="flex items-start gap-3 rounded-md border border-brand/50 bg-brand/10 p-4 sm:items-center sm:p-5">
      <Info className="mt-0.5 size-5 shrink-0 text-brand sm:mt-0" aria-hidden="true" />
      <p className="text-sm">
        <span className="font-heading font-bold uppercase tracking-[0.14em] text-brand">{demo ? "Demo mode" : "No payment now"}</span>
        <span className="mx-2 text-text-muted" aria-hidden="true">
          /
        </span>
        {demo
          ? "No payment is taken. Orders are saved for demonstration only."
          : "We contact you to confirm your order first, then agree how you pay. Please do not pay before we have confirmed it."}
      </p>
    </div>
  );
}

export function CheckoutView({ freeShippingThreshold, shippingFlatFee, demo }: Props) {
  const hydrated = useHydrated();
  const lines = useCart((s) => s.lines);
  const clear = useCart((s) => s.clear);
  const [pending, startTransition] = useTransition();
  const [placed, setPlaced] = useState<(PlacedOrder & { phone: string }) | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const fit = useCartValidation(hydrated && !placed);
  // the server asked for the confirmation even though the cart check had not answered yet
  const [fitAsked, setFitAsked] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<In, unknown, Out>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      line1: "",
      line2: "",
      city: "",
      state: "Maharashtra",
      postalCode: "",
      notes: "",
      policyAccepted: false as unknown as true,
      fitmentConfirmed: false,
    },
  });

  if (placed) {
    return (
      <div className="mx-auto max-w-2xl py-6 text-center" role="status">
        <CheckCircle2 className="mx-auto size-12 text-brand" strokeWidth={1.25} aria-hidden="true" />
        <p className="eyebrow mt-6">{placed.isDemo ? "Demo order placed" : "Order received"}</p>
        <h2 className="display mt-4 text-4xl sm:text-5xl">Thank you</h2>
        <p className="mt-5 text-text-muted">
          Your {placed.isDemo && "demo "}order number is <span className="font-heading font-bold tabular-nums text-white">{placed.orderNumber}</span>.
        </p>
        <dl className="mx-auto mt-8 grid max-w-md gap-3 rounded-md border border-line bg-surface p-6 text-left text-sm">
          <div className="flex justify-between">
            <dt className="text-text-muted">Items</dt>
            <dd className="tabular-nums">{placed.itemCount}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-muted">Subtotal</dt>
            <dd className="tabular-nums">{formatINR(placed.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-muted">Shipping</dt>
            <dd className="tabular-nums">{placed.shippingFee === 0 ? "Free" : formatINR(placed.shippingFee)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-3 font-heading text-lg font-bold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatINR(placed.total)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-3">
            <dt className="text-text-muted">Email</dt>
            <dd className="break-all">{placed.email}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-muted">Phone</dt>
            <dd className="tabular-nums">{placed.phone}</dd>
          </div>
        </dl>
        {!placed.isDemo && (
          <p className="mx-auto mt-6 max-w-md text-left text-sm text-text-muted">
            If your order arrives damaged, defective or with the wrong item, please{" "}
            <Link href={`${ORDER_SUPPORT_PATH}?order=${encodeURIComponent(placed.orderNumber)}`} className="text-white underline underline-offset-4 hover:text-brand">
              report it here
            </Link>{" "}
            within {DAMAGE_REPORT_HOURS} hours of delivery.
          </p>
        )}
        <div className="mx-auto mt-8 max-w-md rounded-md border border-dashed border-line p-5 text-left">
          <h3 className="font-heading text-sm font-semibold uppercase tracking-[0.18em]">What happens next</h3>
          <ul className="mt-3 space-y-2 text-sm text-text-muted">
            {placed.isDemo ? (
              <>
                <li>This was a demonstration order. No payment was taken and nothing will be shipped.</li>
                <li>The order has been saved so the store team can see it in the admin dashboard.</li>
              </>
            ) : (
              <>
                <li>We contact you on the phone number or email above to confirm your order, including fitment and availability.</li>
                <li>No payment has been taken. We agree payment and delivery with you once the order is confirmed.</li>
                <li>
                  {placed.confirmationEmail
                    ? "We are also emailing you a copy of this order. If it does not arrive, check your spam folder and keep your order number."
                    : "Please note your order number. We do not send an automatic confirmation email."}
                </li>
              </>
            )}
          </ul>
        </div>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild variant="brand" size="xl">
            <Link href="/shop">Continue shopping</Link>
          </Button>
          <Button asChild variant="outline-light" size="xl">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div className="grid gap-10 lg:grid-cols-[1fr_26rem]">
        <Skeleton className="h-[40rem] w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="space-y-6">
        <CheckoutNote demo={demo} />
        <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line px-6 py-20 text-center">
          <ShoppingBag className="mb-5 size-10 text-text-muted" strokeWidth={1.25} aria-hidden="true" />
          <h2 className="font-heading text-2xl font-semibold uppercase tracking-tight">Your cart is empty</h2>
          <p className="mt-2 max-w-sm text-sm text-text-muted">Add something to your cart before checking out.</p>
          <Button asChild variant="brand" size="xl" className="mt-8">
            <Link href="/shop">Shop the collection</Link>
          </Button>
        </div>
      </div>
    );
  }

  const subtotal = cartSubtotal(lines);
  const shipping = shippingFor(subtotal, { shippingFlatFee, freeShippingThreshold });
  const total = subtotal + shipping;
  const fitLines = lines.filter((l) => {
    const info = fit?.get(lineKey(l));
    return info ? needsFitmentConfirmation(info) : false;
  });
  const askFitment = fitLines.length > 0 || fitAsked;

  function askForFitment(message: string) {
    setFitAsked(true);
    setError("fitmentConfirmed", { message }, { shouldFocus: true });
    // the box may only now be rendered
    requestAnimationFrame(() => document.getElementById("co-fitmentConfirmed")?.focus());
  }

  function onSubmit(values: Out) {
    setFormError(null);
    if (askFitment && !values.fitmentConfirmed) {
      askForFitment("Please confirm that these parts match your motorcycle.");
      return;
    }
    startTransition(async () => {
      try {
        const res = await placeOrderAction(
          values,
          lines.map((l) => ({ productId: l.productId, variantId: l.variantId ?? null, quantity: l.quantity })),
          demo,
        );
        if (res.ok) {
          clear();
          setPlaced({ ...res.data, phone: values.phone });
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        setFormError(res.error);
        if (res.fieldErrors) {
          for (const [k, v] of Object.entries(res.fieldErrors)) {
            if (!v?.[0]) continue;
            if (k === "fitmentConfirmed") askForFitment(v[0]);
            else setError(k as keyof In, { message: v[0] });
          }
        }
        toast.error(res.error);
      } catch {
        setFormError("We couldn't place your order. Please try again.");
        toast.error("We couldn't place your order. Please try again.");
      }
    });
  }

  const err = (k: keyof In) => errors[k]?.message as string | undefined;
  const reg = (k: keyof In) => ({
    "aria-invalid": !!errors[k],
    "aria-describedby": describedBy(`co-${k}`, err(k)),
  });

  return (
    <div className="space-y-8">
      <CheckoutNote demo={demo} />
      <div className="grid gap-10 lg:grid-cols-[1fr_24rem] xl:grid-cols-[1fr_26rem] xl:gap-16">
        <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate aria-busy={pending} className="space-y-12">
          <fieldset className="space-y-5">
            <legend className="mb-5 font-heading text-xl font-bold uppercase tracking-tight">1. Contact</legend>
            <Field id="co-name" label="Full name" required error={err("name")}>
              <Input id="co-name" autoComplete="name" className={inputClass} {...reg("name")} {...register("name")} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="co-email" label="Email" required error={err("email")}>
                <Input id="co-email" type="email" autoComplete="email" className={inputClass} {...reg("email")} {...register("email")} />
              </Field>
              <Field id="co-phone" label="Phone" required error={err("phone")} hint="10-digit mobile number">
                <Input
                  id="co-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  className={inputClass}
                  aria-invalid={!!errors.phone}
                  aria-describedby={describedBy("co-phone", err("phone"), "x")}
                  {...register("phone")}
                />
              </Field>
            </div>
          </fieldset>

          <fieldset className="space-y-5">
            <legend className="mb-5 font-heading text-xl font-bold uppercase tracking-tight">2. Delivery address</legend>
            <Field id="co-line1" label="Address line 1" required error={err("line1")}>
              <Input id="co-line1" autoComplete="address-line1" className={inputClass} {...reg("line1")} {...register("line1")} />
            </Field>
            <Field id="co-line2" label="Address line 2 (optional)" error={err("line2")}>
              <Input id="co-line2" autoComplete="address-line2" className={inputClass} {...reg("line2")} {...register("line2")} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="co-city" label="City" required error={err("city")}>
                <Input id="co-city" autoComplete="address-level2" className={inputClass} {...reg("city")} {...register("city")} />
              </Field>
              <Field id="co-postalCode" label="PIN code" required error={err("postalCode")}>
                <Input
                  id="co-postalCode"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={6}
                  className={inputClass}
                  {...reg("postalCode")}
                  {...register("postalCode")}
                />
              </Field>
            </div>
            <Field id="co-state" label="State" required error={err("state")}>
              <Controller
                control={control}
                name="state"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="co-state" className={selectTriggerClass} aria-invalid={!!errors.state}>
                      <SelectValue placeholder="Select state" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {INDIAN_STATES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field id="co-notes" label="Order notes (optional)" error={err("notes")}>
              <Textarea id="co-notes" rows={3} className={textareaClass} {...reg("notes")} {...register("notes")} />
            </Field>
          </fieldset>

          <fieldset>
            <legend className="mb-5 font-heading text-xl font-bold uppercase tracking-tight">3. Payment</legend>
            <p className="rounded-md border border-line p-4 text-sm text-text-muted">
              {demo
                ? "No payment is collected in this demo. Placing the order only saves it for demonstration."
                : "Nothing to pay now. After we confirm your order with you, we agree the payment method together."}
            </p>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-5 font-heading text-xl font-bold uppercase tracking-tight">4. Before you order</legend>
            {askFitment && (
              <div className={cn("rounded-md border p-4", errors.fitmentConfirmed || fitAsked ? "border-warning/70" : "border-line")}>
                <p className="mb-3 text-sm leading-relaxed text-text-muted">
                  {fitLines.length > 0 ? (
                    <>
                      Your cart has motorcycle-specific or electrical parts: <span className="text-white">{fitLines.map((l) => l.name).join(", ")}</span>. Check
                      the compatibility shown in the order summary.
                    </>
                  ) : (
                    "Your cart has motorcycle-specific or electrical parts. Check the compatibility shown in the order summary."
                  )}{" "}
                  Not sure? <Link href="/contact" className="text-white underline underline-offset-4 hover:text-brand">Ask us before ordering</Link>.
                </p>
                <label htmlFor="co-fitmentConfirmed" className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
                  <input
                    id="co-fitmentConfirmed"
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-brand"
                    aria-invalid={!!errors.fitmentConfirmed}
                    aria-describedby={describedBy("co-fitmentConfirmed", err("fitmentConfirmed"), "x")}
                    {...register("fitmentConfirmed")}
                  />
                  <span>
                    I have checked that these parts match my motorcycle&apos;s make, model, variant and manufacturing year.
                    <span id="co-fitmentConfirmed-hint" className="mt-1 block text-xs text-text-muted">
                      For ECU and electrical parts, installation by a qualified technician is recommended. Damage caused by improper installation or misuse is
                      not eligible for a remedy from us.
                    </span>
                  </span>
                </label>
                {err("fitmentConfirmed") && (
                  <p id="co-fitmentConfirmed-error" role="alert" className="mt-2 text-xs text-danger">
                    {err("fitmentConfirmed")}
                  </p>
                )}
              </div>
            )}
            <div className={cn("rounded-md border p-4", errors.policyAccepted ? "border-danger" : "border-line")}>
              <label htmlFor="co-policyAccepted" className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
                <input
                  id="co-policyAccepted"
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-brand"
                  aria-invalid={!!errors.policyAccepted}
                  aria-describedby={describedBy("co-policyAccepted", err("policyAccepted"), "x")}
                  {...register("policyAccepted")}
                />
                <span>
                  I have read and accept the{" "}
                  <Link href={NO_RETURNS_PATH} target="_blank" className="text-white underline underline-offset-4 hover:text-brand">
                    No Returns or Exchanges policy
                    <span className="sr-only"> (opens in a new tab)</span>
                  </Link>

                  . Returns or exchanges are not accepted for change of mind or wrong selection. Damaged, defective or wrongly supplied items are still
                  handled under the policy and the law.
                  <span id="co-policyAccepted-hint" className="mt-2 block text-sm text-white/85">
                    {CONSUMER_RIGHTS_STATEMENT}{" "}
                    <span className="text-text-muted">
                      See also our{" "}
                    <Link href="/shipping" target="_blank" className="underline underline-offset-4 hover:text-brand">
                      shipping
                    </Link>{" "}
                    and{" "}
                    <Link href="/privacy" target="_blank" className="underline underline-offset-4 hover:text-brand">
                      privacy
                    </Link>{" "}
                    policies.
                    </span>
                  </span>
                </span>
              </label>
              {err("policyAccepted") && (
                <p id="co-policyAccepted-error" role="alert" className="mt-2 text-xs text-danger">
                  {err("policyAccepted")}
                </p>
              )}
            </div>
          </fieldset>

          <div aria-live="polite">
            {formError && (
              <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
                {formError}
              </p>
            )}
          </div>

          <Button type="submit" variant="brand" size="xl" disabled={pending} className="w-full sm:w-auto">
            {pending && <Loader2 className="animate-spin" data-icon="inline-start" />}
            {pending ? "Placing order" : `${demo ? "Place demo order" : "Place order"} · ${formatINR(total)}`}
          </Button>
        </form>

        <aside aria-label="Order summary" className="h-fit rounded-md border border-line bg-surface p-6 lg:sticky lg:top-28">
          <h2 className="font-heading text-sm font-semibold uppercase tracking-[0.18em]">
            Order summary <span className="text-text-muted">({cartCount(lines)})</span>
          </h2>
          <ul className="mt-5 divide-y divide-line">
            {lines.map((l) => (
              <li key={lineKey(l)} className="flex gap-4 py-4 first:pt-0">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-sm border border-line bg-ink">
                  {l.image && <Image src={imageUrl(l.image, 160)} alt="" fill sizes="64px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium leading-snug">{l.name}</p>
                  {variantLabel(l.variantTitle) && <p className="mt-0.5 text-xs text-white/80">{variantLabel(l.variantTitle)}</p>}
                  <p className="mt-1 text-xs text-text-muted">Qty {l.quantity}</p>
                  {l.toOrder && <p className="mt-1 text-xs text-text-muted">{SUPPLIED_TO_ORDER}</p>}
                  <LineFitStatus info={fit?.get(lineKey(l))} />
                </div>
                <p className="text-sm tabular-nums">{formatINR(l.price * l.quantity)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-3 border-t border-line pt-5 text-sm">
            <div className="flex justify-between">
              <dt className="text-text-muted">Subtotal</dt>
              <dd className="tabular-nums">{formatINR(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-text-muted">Shipping</dt>
              <dd className="tabular-nums">{shipping === 0 ? "Free" : formatINR(shipping)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-4 font-heading text-lg font-bold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatINR(total)}</dd>
            </div>
          </dl>
          <Link href="/cart" className="mt-5 inline-block text-xs text-text-muted underline-offset-4 hover:text-brand hover:underline">
            Edit cart
          </Link>
        </aside>
      </div>
    </div>
  );
}
