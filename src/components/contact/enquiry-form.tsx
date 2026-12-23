"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { submitEnquiry } from "@/actions/storefront";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { focusOnMount } from "@/components/shared/focus-on-mount";
import { enquirySchema } from "@/validations/storefront";
import { Field, describedBy, inputClass, selectTriggerClass, textareaClass } from "./field";
import { formErrorBox, formStyle } from "./form-style";

type In = z.input<typeof enquirySchema>;
type Out = z.output<typeof enquirySchema>;

type Props = {
  type: "PRODUCT" | "CONTACT" | "MODIFICATION";
  idPrefix: string;
  productId?: string;
  defaultBikeModel?: string;
  defaultSubject?: string;
  defaultMessage?: string;
  /** When provided the subject renders as a Select; otherwise defaultSubject is sent silently. */
  subjectOptions?: string[];
  showBike?: boolean;
  submitLabel?: string;
  successTitle?: string;
  successBody?: string;
  messageLabel?: string;
  messagePlaceholder?: string;
};

export function EnquiryForm({
  type,
  idPrefix,
  productId,
  defaultBikeModel = "",
  defaultSubject = "",
  defaultMessage = "",
  subjectOptions,
  showBike = true,
  submitLabel = "Send message",
  successTitle = "Message sent",
  successBody = "Thanks, we have your message and will reply by email or phone.",
  messageLabel = "Message",
  messagePlaceholder = "Tell us what you need",
}: Props) {
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<In, unknown, Out>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      type,
      name: "",
      email: "",
      phone: "",
      subject: defaultSubject,
      message: defaultMessage,
      bikeModel: defaultBikeModel,
      productId: productId ?? "",
      website: "",
    },
  });

  function onSubmit(values: Out) {
    setFormError(null);
    if (!values.email && !values.phone) {
      const msg = "Add an email or phone number so we can reply";
      setError("email", { message: msg });
      setError("phone", { message: msg });
      return;
    }
    startTransition(async () => {
      try {
        const res = await submitEnquiry(values);
        if (res.ok) {
          setSent(true);
          reset();
          return;
        }
        setFormError(res.error);
        if (res.fieldErrors) {
          for (const [k, v] of Object.entries(res.fieldErrors)) {
            if (v?.[0]) setError(k as keyof In, { message: v[0] });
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
      <div role="status" className="rounded-panel border border-line bg-surface px-6 py-10 sm:p-10">
        <span className="flex size-11 items-center justify-center rounded-full bg-brand text-ink">
          <Check className="size-5" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <h3 ref={focusOnMount} tabIndex={-1} className="type-h3 mt-6 outline-none">{successTitle}</h3>
        <p className="mt-2.5 max-w-md text-base leading-relaxed text-text-muted">{successBody}</p>
        <Button type="button" variant="outline-light" size="lg" className="mt-7" onClick={() => setSent(false)}>
          Send another
        </Button>
      </div>
    );
  }

  const id = (n: string) => `${idPrefix}-${n}`;
  const err = (k: keyof In) => errors[k]?.message as string | undefined;

  return (
    // method="post": a submit before hydration must never put the visitor's details in the URL
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className={cn("space-y-6", formStyle)} aria-busy={pending}>
      <input type="hidden" {...register("type")} />
      <input type="hidden" {...register("productId")} />
      <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
        <Field id={id("name")} label="Your name" required error={err("name")}>
          <Input
            id={id("name")}
            autoComplete="name"
            className={inputClass}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy(id("name"), err("name"))}
            {...register("name")}
          />
        </Field>
        <Field id={id("email")} label="Email" error={err("email")} hint="Email or phone required">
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
        <Field id={id("phone")} label="Phone" error={err("phone")} hint="10-digit Indian mobile number">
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
        {showBike && (
          <Field id={id("bike")} label="Your bike" error={err("bikeModel")} hint="Make, model and year, if you know it">
            <Input
              id={id("bike")}
              className={inputClass}
              aria-invalid={!!errors.bikeModel}
              aria-describedby={describedBy(id("bike"), err("bikeModel"), "x")}
              {...register("bikeModel")}
            />
          </Field>
        )}
        {subjectOptions && (
          <Field id={id("subject")} label="Subject" error={err("subject")} className="sm:col-span-2">
            <Controller
              control={control}
              name="subject"
              render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <SelectTrigger id={id("subject")} className={selectTriggerClass} aria-invalid={!!errors.subject}>
                    <SelectValue placeholder="Choose a subject" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjectOptions.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        )}
      </div>
      {!subjectOptions && <input type="hidden" {...register("subject")} />}
      {/* Honeypot: hidden from people and assistive tech; bots tend to fill it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label htmlFor={id("website")}>Website</label>
        <input id={id("website")} type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>
      <Field id={id("message")} label={messageLabel} required error={err("message")}>
        <Textarea
          id={id("message")}
          rows={5}
          placeholder={messagePlaceholder}
          className={textareaClass}
          aria-invalid={!!errors.message}
          aria-describedby={describedBy(id("message"), err("message"))}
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

      <Button type="submit" variant="brand" size="xl" disabled={pending} className="w-full sm:w-auto">
        {pending ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Send data-icon="inline-start" />}
        {pending ? "Sending" : submitLabel}
      </Button>
    </form>
  );
}
