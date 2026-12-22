"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { saveSettingsAction } from "@/actions/admin/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatINR } from "@/lib/format";
import { settingsSchema, type SettingsInput } from "@/validations/admin";
import { ConfirmDialog } from "./confirm-dialog";
import { Field, Section, applyServerErrors, numberField } from "./form-bits";
import { ImageUrlField } from "./image-tools";
import { runConfirmed } from "./reauth";

/** What a save changes that customers feel straight away; these are confirmed first. */
function riskyChanges(saved: SettingsInput, next: SettingsInput): string[] {
  const out: string[] = [];
  if (saved.demoMode !== next.demoMode)
    out.push(next.demoMode ? "The checkout becomes a demo again: customers can no longer place real orders." : "Customers can place real orders. You must arrange payment and delivery for each one.");
  if (saved.shippingFlatFee !== next.shippingFlatFee) out.push(`Flat shipping fee changes from ${formatINR(saved.shippingFlatFee)} to ${formatINR(next.shippingFlatFee)}.`);
  if (saved.freeShippingThreshold !== next.freeShippingThreshold)
    out.push(`Free shipping starts at ${formatINR(next.freeShippingThreshold)} instead of ${formatINR(saved.freeShippingThreshold)}.`);
  return out;
}

export function SettingsForm({ initial, canPayments = true }: { initial: SettingsInput; canPayments?: boolean }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(initial);
  const [confirm, setConfirm] = useState<{ values: SettingsInput; changes: string[] } | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm<SettingsInput>({ resolver: zodResolver(settingsSchema), defaultValues: initial });

  async function save(values: SettingsInput) {
    setConfirm(null);
    setSaving(true);
    try {
      const res = await runConfirmed(() => saveSettingsAction(values));
      if (res.ok) {
        toast.success("Settings saved — storefront updated");
        reset(values);
        setSaved(values);
      } else {
        toast.error(res.error);
        applyServerErrors(setError, res.fieldErrors);
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const onSubmit = handleSubmit(
    (values) => {
      const changes = riskyChanges(saved, values);
      if (changes.length) setConfirm({ values, changes });
      else void save(values);
    },
    () => toast.error("Please fix the highlighted fields."),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 pb-20">
      <Section title="Business profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business name" htmlFor="businessName" required error={errors.businessName?.message}>
            <Input id="businessName" {...register("businessName")} aria-invalid={!!errors.businessName} />
          </Field>
          <Field label="Tagline" htmlFor="tagline" error={errors.tagline?.message}>
            <Input id="tagline" {...register("tagline")} />
          </Field>
        </div>
        <Field label="Description" htmlFor="description" error={errors.description?.message}>
          <Textarea id="description" rows={3} {...register("description")} />
        </Field>
        <Field label="Logo">
          <Controller control={control} name="logoUrl" render={({ field }) => <ImageUrlField value={field.value} onChange={field.onChange} folder="brand" error={errors.logoUrl?.message} />} />
        </Field>
      </Section>

      <Section title="Contact" description="Leave blank until the business confirms its details; the storefront shows “To be confirmed”.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" htmlFor="phone" error={errors.phone?.message}>
            <Input id="phone" inputMode="tel" {...register("phone")} aria-invalid={!!errors.phone} />
          </Field>
          <Field
            label="WhatsApp number"
            htmlFor="whatsappNumber"
            error={errors.whatsappNumber?.message}
            hint="Digits only, e.g. 91XXXXXXXXXX. A 10-digit Indian mobile number gets 91 added automatically. While this is empty, WhatsApp buttons on the shop link to the Contact page instead."
          >
            <Input id="whatsappNumber" inputMode="numeric" placeholder="91XXXXXXXXXX" {...register("whatsappNumber")} aria-invalid={!!errors.whatsappNumber} />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" {...register("email")} aria-invalid={!!errors.email} />
          </Field>
          <Field label="Business hours" htmlFor="businessHours" error={errors.businessHours?.message}>
            <Input id="businessHours" placeholder="Mon–Sat, 10:00–19:00" {...register("businessHours")} />
          </Field>
        </div>
        <Field label="Address" htmlFor="addressLine" error={errors.addressLine?.message}>
          <Input id="addressLine" {...register("addressLine")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="City" htmlFor="city" required error={errors.city?.message}>
            <Input id="city" {...register("city")} aria-invalid={!!errors.city} />
          </Field>
          <Field label="State" htmlFor="state" required error={errors.state?.message}>
            <Input id="state" {...register("state")} aria-invalid={!!errors.state} />
          </Field>
        </div>
      </Section>

      <Section title="Social links" description="Full https:// URLs. Leave empty to hide an icon.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Instagram" htmlFor="instagramUrl" error={errors.instagramUrl?.message}>
            <Input id="instagramUrl" type="url" placeholder="https://instagram.com/…" {...register("instagramUrl")} aria-invalid={!!errors.instagramUrl} />
          </Field>
          <Field label="Facebook" htmlFor="facebookUrl" error={errors.facebookUrl?.message}>
            <Input id="facebookUrl" type="url" placeholder="https://facebook.com/…" {...register("facebookUrl")} aria-invalid={!!errors.facebookUrl} />
          </Field>
          <Field label="YouTube" htmlFor="youtubeUrl" error={errors.youtubeUrl?.message}>
            <Input id="youtubeUrl" type="url" placeholder="https://youtube.com/…" {...register("youtubeUrl")} aria-invalid={!!errors.youtubeUrl} />
          </Field>
        </div>
      </Section>

      <Section title="Announcement bar">
        <Controller
          control={control}
          name="announcementEnabled"
          render={({ field }) => (
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>
                Show announcement bar <span className="block text-xs text-text-muted">Appears above the storefront header</span>
              </span>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </label>
          )}
        />
        <Field label="Announcement text" htmlFor="announcement" error={errors.announcement?.message}>
          <Input id="announcement" {...register("announcement")} />
        </Field>
      </Section>

      <Section title="Orders">
        <Controller
          control={control}
          name="demoMode"
          render={({ field }) => (
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>
                Take real orders
                <span className="block text-xs text-text-muted">
                  On: customers place real orders and you arrange payment with them. Off: the checkout is a demo and says nothing will be shipped.
                </span>
              </span>
              <Switch checked={!field.value} onCheckedChange={(on) => field.onChange(!on)} disabled={!canPayments} aria-label="Take real orders" />
            </label>
          )}
        />
        {!canPayments && <p className="text-xs text-text-muted">Only a Super Admin or Admin can change this.</p>}
      </Section>

      <Section title="Shipping (₹)">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Flat shipping fee" htmlFor="shippingFlatFee" required error={errors.shippingFlatFee?.message}>
            <Input id="shippingFlatFee" type="number" min={0} {...register("shippingFlatFee", numberField)} aria-invalid={!!errors.shippingFlatFee} />
          </Field>
          <Field label="Free shipping threshold" htmlFor="freeShippingThreshold" required error={errors.freeShippingThreshold?.message} hint="Orders at or above this subtotal ship free.">
            <Input id="freeShippingThreshold" type="number" min={0} {...register("freeShippingThreshold", numberField)} aria-invalid={!!errors.freeShippingThreshold} />
          </Field>
        </div>
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:left-60">
        {isDirty && <span className="text-xs text-text-muted">Unsaved changes</span>}
        <Button type="submit" variant="brand" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />} Save settings
        </Button>
      </div>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Save these changes?"
        description={
          <>
            <span className="block">This affects customers as soon as you save:</span>
            <ul className="list-disc space-y-1 pl-5 text-left">
              {confirm?.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </>
        }
        confirmLabel="Save settings"
        busy={saving}
        onConfirm={() => confirm && void save(confirm.values)}
      />
    </form>
  );
}
