"use client";

import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { submitPowertronicEnquiry } from "@/actions/powertronic";
import { Field, describedBy, inputClass, textareaClass } from "@/components/contact/field";
import { formErrorBox, formStyle } from "@/components/contact/form-style";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { focusOnMount } from "@/components/shared/focus-on-mount";
import {
  installationEnquirySchema,
  type InstallationEnquiryIn,
  type InstallationEnquiryOut,
} from "./installation-schema";
import { ENQUIRY_NAME_FIELD_ID, usePowertronicPrefill } from "./shared";

/** `initialBike` pre-fills the motorcycle (e.g. from a listing's "Installation" link or a listing product page). */
export function InstallationEnquiryForm({ initialBike }: { initialBike?: string | null } = {}) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const prefillBike = usePowertronicPrefill((s) => s.bike);
  const prefillNonce = usePowertronicPrefill((s) => s.nonce);
  // The success state belongs to the prefill it was sent with; a new pick from the selector re-opens the form.
  const [sentFor, setSentFor] = useState<number | null>(null);
  const sent = sentFor === prefillNonce;
  const setSent = (v: boolean) => setSentFor(v ? prefillNonce : null);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors },
  } = useForm<InstallationEnquiryIn, unknown, InstallationEnquiryOut>({
    resolver: zodResolver(installationEnquirySchema),
    defaultValues: { name: "", phone: "", email: "", bike: (initialBike ?? "").trim().slice(0, 160), message: "", website: "" },
  });

  // Selector → form: "Installation enquiry" pre-fills the bike.
  useEffect(() => {
    if (!prefillNonce) return;
    setValue("bike", prefillBike, { shouldDirty: true, shouldValidate: false });
  }, [prefillNonce, prefillBike, setValue]);

  function onSubmit(values: InstallationEnquiryOut) {
    setFormError(null);
    startTransition(async () => {
      try {
        const res = await submitPowertronicEnquiry(values);
        if (res.ok) {
          setSent(true);
          reset();
          return;
        }
        setFormError(res.error);
        if (res.fieldErrors) {
          for (const [k, v] of Object.entries(res.fieldErrors)) {
            if (v?.[0]) setError(k as keyof InstallationEnquiryIn, { message: v[0] });
          }
        }
        toast.error(res.error);
      } catch {
        setFormError("Something went wrong. Please try again.");
        toast.error("Something went wrong. Please try again.");
      }
    });
  }

  if (sent) {
    return (
      <div role="status" className="rounded-panel border border-line bg-surface p-8 text-center shadow-card sm:p-12">
        <CheckCircle2 className="mx-auto size-10 text-brand" strokeWidth={1.5} aria-hidden="true" />
        <h3 ref={focusOnMount} tabIndex={-1} className="type-h3 mt-5 outline-none">Enquiry received</h3>
        <p className="type-body mx-auto mt-3 max-w-md text-text-muted">
          Thanks. Our team will confirm PowerTRONIC compatibility for your motorcycle and call you back with a quote for the unit and
          installation.
        </p>
        <Button type="button" variant="surface" size="lg" className="mt-7" onClick={() => setSent(false)}>
          Send another enquiry
        </Button>
      </div>
    );
  }

  const id = (n: string) => `pt-enquiry-${n}`;
  const err = (k: keyof InstallationEnquiryIn) => errors[k]?.message as string | undefined;

  return (
    <form
      method="post"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-busy={pending}
      aria-label="PowerTRONIC installation enquiry"
      className={cn("relative space-y-6 self-start overflow-hidden rounded-panel border border-line bg-surface p-5 shadow-card sm:p-8", formStyle)}
    >
      {/* Honeypot: hidden from people and assistive tech; bots tend to fill it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label htmlFor={id("website")}>Website</label>
        <input id={id("website")} type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field id={ENQUIRY_NAME_FIELD_ID} label="Your name" required error={err("name")}>
          <Input
            id={ENQUIRY_NAME_FIELD_ID}
            autoComplete="name"
            className={inputClass}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy(ENQUIRY_NAME_FIELD_ID, err("name"))}
            {...register("name")}
          />
        </Field>
        <Field id={id("phone")} label="Mobile number" required error={err("phone")} hint="10-digit Indian mobile number">
          <Input
            id={id("phone")}
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            className={inputClass}
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy(id("phone"), err("phone"), "x")}
            {...register("phone")}
          />
        </Field>
        <Field id={id("email")} label="Email" error={err("email")} hint="Optional">
          <Input
            id={id("email")}
            type="email"
            autoComplete="email"
            className={inputClass}
            aria-invalid={!!errors.email}
            aria-describedby={describedBy(id("email"), err("email"), "x")}
            {...register("email")}
          />
        </Field>
        <Field id={id("bike")} label="Your motorcycle" required error={err("bike")} hint="Make, model and year">
          <Input
            id={id("bike")}
            placeholder="e.g. KTM Duke 390 — 2018"
            className={inputClass}
            aria-invalid={!!errors.bike}
            aria-describedby={describedBy(id("bike"), err("bike"), "x")}
            {...register("bike")}
          />
        </Field>
      </div>
      <Field id={id("message")} label="Anything else?" error={err("message")} hint="Optional — how you ride, modifications already fitted, preferred time to call">
        <Textarea
          id={id("message")}
          rows={4}
          className={textareaClass}
          aria-invalid={!!errors.message}
          aria-describedby={describedBy(id("message"), err("message"), "x")}
          {...register("message")}
        />
      </Field>

      <div aria-live="polite">
        {formError && (
          <p role="alert" className={formErrorBox}>
            {formError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Button type="submit" variant="brand" size="xl" disabled={pending} className="w-full sm:w-auto">
          {pending ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Send data-icon="inline-start" />}
          {pending ? "Sending" : "Send enquiry"}
        </Button>
        <p className="type-small text-text-muted sm:max-w-[18rem] sm:text-right">
          No payment now. We confirm fitment and quote before any work starts.
        </p>
      </div>
    </form>
  );
}
