"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronDown, Info, Loader2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { placeOrderAction, type PlacedOrder } from "@/actions/storefront";
import { Field, describedBy, inputClass, selectTriggerClass, textareaClass } from "@/components/contact/field";
import { formErrorBox, formPanel, formStyle } from "@/components/contact/form-style";
import { LineThumb } from "@/components/cart/cart-parts";
import { LineFitStatus } from "@/components/cart/line-fit-status";
import { useCartValidation } from "@/components/cart/use-cart-validation";
import { CONSUMER_RIGHTS_STATEMENT, DAMAGE_REPORT_HOURS, NO_RETURNS_PATH, ORDER_SUPPORT_PATH } from "@/content/policies";
import { needsFitmentConfirmation } from "@/lib/policy/fitment";
import { cn } from "@/lib/utils";
import { focusOnMount } from "@/components/shared/focus-on-mount";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR } from "@/lib/format";
import { cartCount, cartSubtotal, lineKey, useCart, variantLabel } from "@/lib/stores/cart";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import type { CheckoutPrefill } from "@/services/account";
import type { CartLine } from "@/types";
import { checkoutSchema, INDIAN_STATES } from "@/validations/storefront";
import { shippingFor } from "@/lib/shipping";
import { captureClientFailure } from "@/lib/monitoring/capture";

type In = z.input<typeof checkoutSchema>;
type Out = z.output<typeof checkoutSchema>;

type Props = {
  freeShippingThreshold: number;
  shippingFlatFee: number;
  demo: boolean;
  /** The signed-in customer, "signed-out", or nothing when the shop has no accounts. */
  account?: { email: string } | "signed-out";
  prefill?: Partial<CheckoutPrefill>;
};

const LAYOUT = "grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_26rem] xl:gap-14";
const textLink = "text-white underline underline-offset-4 transition-colors hover:text-brand";

function CheckoutNote({ demo }: { demo: boolean }) {
  return (
    <div role="note" className="flex items-start gap-3.5 rounded-panel border border-line bg-surface p-5 sm:px-8">
      <Info className="mt-0.5 size-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
      <div className="max-w-3xl">
        <p className="type-h4">{demo ? "Demo mode" : "No payment now"}</p>
        <p className="mt-1 text-[0.9375rem] leading-relaxed text-text-muted">
          {demo
            ? "No payment is taken. Orders are saved for demonstration only."
            : "We contact you to confirm your order first, then agree how you pay. Please do not pay before we have confirmed it."}
        </p>
      </div>
    </div>
  );
}

/** Numbered step title. It is the <legend> of its fieldset. */
function StepLegend({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <legend className="mb-6 flex items-center gap-3.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong font-heading text-sm font-medium tabular-nums text-text-muted">
        {n}
        <span className="sr-only">.</span>
      </span>
      <span className="type-h3">{children}</span>
    </legend>
  );
}

function Row({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "items-baseline border-t border-line pt-4 font-heading font-semibold")}>
      <dt className={strong ? "text-base" : "text-text-muted"}>{label}</dt>
      <dd className={cn("tabular-nums", strong && "text-2xl tracking-tight")}>{children}</dd>
    </div>
  );
}

export function CheckoutView({ freeShippingThreshold, shippingFlatFee, demo, account, prefill }: Props) {
  const hydrated = useHydrated();
  const lines = useCart((s) => s.lines);
  const clear = useCart((s) => s.clear);
  const [pending, startTransition] = useTransition();
  const [placed, setPlaced] = useState<(PlacedOrder & { phone: string }) | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const fit = useCartValidation(hydrated && !placed);
  // the server asked for the confirmation even though the cart check had not answered yet
  const [fitAsked, setFitAsked] = useState(false);
  // phones and tablets only: the summary starts closed, so the form is the first thing on the screen
  const [summaryOpen, setSummaryOpen] = useState(false);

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
      ...prefill,
      policyAccepted: false as unknown as true,
      fitmentConfirmed: false,
    },
  });

  if (placed) {
    return (
      <div className={cn(LAYOUT, "gap-10")} role="status">
        <div className="min-w-0">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand text-ink">
            <Check className="size-6" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <p className="eyebrow mt-7">{placed.isDemo ? "Demo order placed" : "Order received"}</p>
          <h2 ref={focusOnMount} tabIndex={-1} className="display type-h2 mt-4 outline-none">Thank you</h2>
          <p className="type-lead mt-5 text-text-muted">
            Your {placed.isDemo && "demo "}order number is{" "}
            <span className="whitespace-nowrap font-heading font-semibold tabular-nums text-white">{placed.orderNumber}</span>.
          </p>

          <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4 text-base">
            <div className="min-w-0">
              <dt className="type-label text-text-muted">Email</dt>
              <dd className="mt-1 break-all">{placed.email}</dd>
            </div>
            <div>
              <dt className="type-label text-text-muted">Phone</dt>
              <dd className="mt-1 tabular-nums">{placed.phone}</dd>
            </div>
          </dl>

          <div className="mt-10 max-w-2xl border-t border-line pt-8">
            <h3 className="type-h3">What happens next</h3>
            <ul className="mt-5 space-y-4">
              {(placed.isDemo
                ? [
                    "This was a demonstration order. No payment was taken and nothing will be shipped.",
                    "The order has been saved so the store team can see it in the admin dashboard.",
                  ]
                : [
                    "We contact you on the phone number or email above to confirm your order, including fitment and availability.",
                    "No payment has been taken. We agree payment and delivery with you once the order is confirmed.",
                    "Please note your order number. We do not send an automatic confirmation email.",
                  ]
              ).map((step) => (
                <li key={step} className="flex gap-3.5 text-base leading-relaxed text-white/85">
                  <span aria-hidden="true" className="mt-[0.75em] h-0.5 w-3 shrink-0 bg-brand" />
                  {step}
                </li>
              ))}
            </ul>
            {!placed.isDemo && (
              <p className="mt-7 text-[0.9375rem] leading-relaxed text-text-muted">
                If your order arrives damaged, defective or with the wrong item, please{" "}
                <Link href={`${ORDER_SUPPORT_PATH}?order=${encodeURIComponent(placed.orderNumber)}`} className={textLink}>
                  report it here
                </Link>{" "}
                within {DAMAGE_REPORT_HOURS} hours of delivery.
              </p>
            )}
          </div>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="xl">
              <Link href="/shop">Continue shopping</Link>
            </Button>
            <Button asChild variant="outline-light" size="xl">
              <Link href="/">Back to home</Link>
            </Button>
          </div>
        </div>

        <dl className="h-fit space-y-3 rounded-panel border border-line bg-surface p-6 text-[0.9375rem] shadow-card sm:p-7">
          <Row label="Items">{placed.itemCount}</Row>
          <Row label="Subtotal">{formatINR(placed.subtotal)}</Row>
          <Row label="Shipping">{placed.shippingFee === 0 ? "Free" : formatINR(placed.shippingFee)}</Row>
          <Row label="Total" strong>
            {formatINR(placed.total)}
          </Row>
        </dl>
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div role="status" aria-label="Loading checkout" className={LAYOUT}>
        <div className="skeleton h-16 w-full rounded-panel lg:order-last lg:h-96" />
        <div className="skeleton h-[40rem] w-full rounded-panel" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <EmptyState
        as="h2"
        icon={ShoppingBag}
        title="Your cart is empty"
        description="Add something to your cart before checking out."
        action={{ href: "/shop", label: "Shop the collection" }}
      >
        <Button asChild variant="outline-light" size="lg">
          <Link href="/shop-by-bike">Shop by bike</Link>
        </Button>
      </EmptyState>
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
      } catch (e) {
        captureClientFailure("checkout", e);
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
    <div className={LAYOUT}>
      <OrderSummary
        lines={lines}
        fit={fit}
        subtotal={subtotal}
        shipping={shipping}
        total={total}
        open={summaryOpen}
        onToggle={() => setSummaryOpen((o) => !o)}
      />

      <form
        method="post"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        aria-busy={pending}
        className={cn("min-w-0 space-y-5 lg:col-start-1 lg:row-start-1", formStyle)}
      >
        <CheckoutNote demo={demo} />
        <div className={formPanel}>
          <fieldset className="space-y-5">
            <StepLegend n={1}>Contact</StepLegend>
            {account && (
              <p className="-mt-2 text-[0.9375rem] leading-relaxed text-text-muted">
                {account === "signed-out" ? (
                  <>
                    Have an account?{" "}
                    <Link href="/account/sign-in?next=/checkout" prefetch={false} className={textLink}>
                      Sign in
                    </Link>
                    . You can also order without one.
                  </>
                ) : (
                  <>
                    Signed in as <span className="break-all text-white">{account.email}</span>. This order will be saved in your account.
                  </>
                )}
              </p>
            )}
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
        </div>

        <div className={formPanel}>
          <fieldset className="space-y-5">
            <StepLegend n={2}>Delivery address</StepLegend>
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
        </div>

        <div className={formPanel}>
          <fieldset>
            <StepLegend n={3}>Payment</StepLegend>
            <p className="max-w-2xl text-base leading-relaxed text-text-muted">
              {demo
                ? "No payment is collected in this demo. Placing the order only saves it for demonstration."
                : "Nothing to pay now. After we confirm your order with you, we agree the payment method together."}
            </p>
          </fieldset>
        </div>

        <div className={formPanel}>
          <fieldset className="space-y-4">
            <StepLegend n={4}>Before you order</StepLegend>
            {askFitment && (
              <div className={cn("rounded-card border bg-surface p-4 sm:p-5", errors.fitmentConfirmed || fitAsked ? "border-warning/70" : "border-line-strong")}>
                <p className="text-[0.9375rem] leading-relaxed text-text-muted">
                  {fitLines.length > 0 ? (
                    <>
                      Your cart has motorcycle-specific or electrical parts: <span className="text-white">{fitLines.map((l) => l.name).join(", ")}</span>. Check
                      the compatibility shown in the order summary.
                    </>
                  ) : (
                    "Your cart has motorcycle-specific or electrical parts. Check the compatibility shown in the order summary."
                  )}{" "}
                  Not sure? <Link href="/contact" className={textLink}>Ask us before ordering</Link>.
                </p>
                {/* phones and tablets: the order summary may be closed, so its compatibility notes are repeated here */}
                {fitLines.length > 0 && (
                  <ul className="mt-4 space-y-3 lg:hidden">
                    {fitLines.map((l) => (
                      <li key={lineKey(l)} className="border-l-2 border-line-strong pl-3.5">
                        <p className="text-sm font-medium">{l.name}</p>
                        <LineFitStatus info={fit?.get(lineKey(l))} />
                      </li>
                    ))}
                  </ul>
                )}
                <label htmlFor="co-fitmentConfirmed" className="mt-4 flex cursor-pointer items-start gap-3.5 border-t border-line pt-4 text-[0.9375rem] leading-relaxed">
                  <input
                    id="co-fitmentConfirmed"
                    type="checkbox"
                    className="mt-0.5 size-5 shrink-0 cursor-pointer accent-brand"
                    aria-invalid={!!errors.fitmentConfirmed}
                    aria-describedby={describedBy("co-fitmentConfirmed", err("fitmentConfirmed"), "x")}
                    {...register("fitmentConfirmed")}
                  />
                  <span>
                    I have checked that these parts match my motorcycle&apos;s make, model, variant and manufacturing year.
                    <span id="co-fitmentConfirmed-hint" className="mt-1.5 block text-text-muted">
                      For ECU and electrical parts, installation by a qualified technician is recommended. Damage caused by improper installation or misuse is
                      not eligible for a remedy from us.
                    </span>
                  </span>
                </label>
                {err("fitmentConfirmed") && (
                  <p id="co-fitmentConfirmed-error" role="alert" className="mt-3 text-danger">
                    {err("fitmentConfirmed")}
                  </p>
                )}
              </div>
            )}
            <div className={cn("rounded-card border bg-surface p-4 sm:p-5", errors.policyAccepted ? "border-danger" : "border-line-strong")}>
              <label htmlFor="co-policyAccepted" className="flex cursor-pointer items-start gap-3.5 text-[0.9375rem] leading-relaxed">
                <input
                  id="co-policyAccepted"
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 cursor-pointer accent-brand"
                  aria-invalid={!!errors.policyAccepted}
                  aria-describedby={describedBy("co-policyAccepted", err("policyAccepted"), "x")}
                  {...register("policyAccepted")}
                />
                <span>
                  I have read and accept the{" "}
                  <Link href={NO_RETURNS_PATH} target="_blank" className={textLink}>
                    No Returns or Exchanges policy
                    <span className="sr-only"> (opens in a new tab)</span>
                  </Link>

                  . Returns or exchanges are not accepted for change of mind or wrong selection. Damaged, defective or wrongly supplied items are still
                  handled under the policy and the law.
                  <span id="co-policyAccepted-hint" className="mt-2.5 block text-white/85">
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
                <p id="co-policyAccepted-error" role="alert" className="mt-3 text-danger">
                  {err("policyAccepted")}
                </p>
              )}
            </div>
          </fieldset>
        </div>

        <div aria-live="polite">
          {formError && (
            <p role="alert" className={formErrorBox}>
              {formError}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4 pt-1 sm:flex-row sm:items-center sm:gap-6">
          <Button type="submit" variant="brand" size="xl" disabled={pending} className="w-full sm:w-auto sm:min-w-72">
            {pending && <Loader2 className="animate-spin" data-icon="inline-start" />}
            {pending ? "Placing order" : `${demo ? "Place demo order" : "Place order"} · ${formatINR(total)}`}
          </Button>
          <p className="text-sm text-text-muted">{shipping === 0 ? "The total includes free shipping." : `The total includes ${formatINR(shipping)} shipping.`}</p>
        </div>
      </form>
    </div>
  );
}

/** Sticky panel beside the form on desktop. On smaller screens a bar above the form that opens and closes. */
function OrderSummary({
  lines,
  fit,
  subtotal,
  shipping,
  total,
  open,
  onToggle,
}: {
  lines: CartLine[];
  fit: ReturnType<typeof useCartValidation>;
  subtotal: number;
  shipping: number;
  total: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <aside
      aria-label="Order summary"
      className="h-fit rounded-panel border border-line bg-surface shadow-card lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1 lg:flex lg:max-h-[calc(100dvh-8rem)] lg:flex-col"
    >
      <h2 className="lg:hidden">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="co-summary"
          className="flex min-h-16 w-full items-center gap-3 rounded-panel px-5 text-left tracking-normal"
        >
          <ShoppingBag className="size-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-heading text-[0.9375rem] font-medium">
            Order summary <span className="text-text-muted">({cartCount(lines)})</span>
          </span>
          <span className="ml-auto font-heading text-base font-semibold tabular-nums">{formatINR(total)}</span>
          <ChevronDown className={cn("size-5 shrink-0 text-text-muted transition-transform duration-300", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h2>
      <div id="co-summary" className={cn("min-h-0 flex-col border-t border-line lg:flex lg:border-t-0", open ? "flex" : "hidden")}>
        <h2 className="type-h3 hidden px-7 pt-7 lg:block">
          Order summary <span className="text-text-muted">({cartCount(lines)})</span>
        </h2>
        <ul className="min-h-0 divide-y divide-line px-5 lg:mt-3 lg:overflow-y-auto lg:px-7">
          {lines.map((l) => (
            <li key={lineKey(l)} className="flex gap-4 py-4">
              <LineThumb src={l.image} sizes="64px" className="size-16" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-4 text-[0.9375rem] leading-snug">
                  <p className="min-w-0 break-words font-medium">{l.name}</p>
                  <p className="tabular-nums">{formatINR(l.price * l.quantity)}</p>
                </div>
                {variantLabel(l.variantTitle) && <p className="mt-0.5 text-sm text-white/85">{variantLabel(l.variantTitle)}</p>}
                <p className="mt-1 text-[0.8125rem] text-text-muted">
                  Qty {l.quantity}
                  {l.toOrder && ` · ${SUPPLIED_TO_ORDER}`}
                </p>
                <LineFitStatus info={fit?.get(lineKey(l))} />
              </div>
            </li>
          ))}
        </ul>
        <div className="border-t border-line px-5 pb-4 pt-5 lg:px-7 lg:pb-5">
          <dl className="space-y-3 text-[0.9375rem]">
            <Row label="Subtotal">{formatINR(subtotal)}</Row>
            <Row label="Shipping">{shipping === 0 ? "Free" : formatINR(shipping)}</Row>
            <Row label="Total" strong>
              {formatINR(total)}
            </Row>
          </dl>
          <Link
            href="/cart"
            className="mt-2 inline-flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 transition-colors hover:text-brand"
          >
            Edit cart
          </Link>
        </div>
      </div>
    </aside>
  );
}
