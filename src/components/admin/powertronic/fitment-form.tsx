"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { createManufacturerAction, saveFitmentAction } from "@/actions/admin/powertronic";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatINR } from "@/lib/format";
import { FITMENT_SOURCE_LABEL, FITMENT_SOURCE_TYPES, FITMENT_STATUSES, FITMENT_STATUS_LABEL } from "@/lib/powertronic/constants";
import { parseYearLabel } from "@/lib/powertronic/years";
import { fitmentSchema, isOfficialSourceUrl, type FitmentInput } from "@/validations/powertronic";
import { Field, Section, applyServerErrors, nullableNumberField } from "../form-bits";
import { CustomerPreview } from "./customer-preview";

type Options = {
  manufacturers: { id: string; name: string }[];
  motorcycles: { id: string; model: string; brandId: string; yearFrom: number; yearTo: number | null; isActive: boolean }[];
};

const NONE = "__none";

function todayInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function YearPreview({ label }: { label: string }) {
  if (!label.trim()) return <p className="text-xs text-text-muted">e.g. 2017, 2017–2019, 2016–2021 &amp; 2023, or Not specified</p>;
  let p: ReturnType<typeof parseYearLabel> | null = null;
  let error = "";
  try {
    p = parseYearLabel(label);
  } catch (e) {
    error = e instanceof Error ? e.message : "Unreadable year label";
  }
  if (!p)
    return (
      <p role="alert" className="text-xs text-danger">
        {error}
      </p>
    );
  if (!p.specified) return <p className="text-xs text-warning">No years specified — customers are asked to contact the team for this record.</p>;
  return (
    <p className="text-xs text-success">
      Covers {p.years.length} model year{p.years.length === 1 ? "" : "s"}: {p.years.join(", ")}
    </p>
  );
}

export function FitmentForm({
  id,
  initial,
  initialMrpConfirmedAt,
  options,
  isAdmin,
  side,
}: {
  id: string | null;
  initial: FitmentInput;
  initialMrpConfirmedAt?: string | null;
  options: Options;
  isAdmin: boolean;
  side?: React.ReactNode;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<{ message: string; duplicateId?: string } | null>(null);
  const [manufacturers, setManufacturers] = useState(options.manufacturers);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    reset,
    getValues,
    formState: { errors, isDirty },
  } = useForm<FitmentInput>({ resolver: zodResolver(fitmentSchema), defaultValues: initial });

  const w = useWatch({ control });
  const manufacturerId = w.manufacturerId ?? "";
  const bikes = useMemo(() => options.motorcycles.filter((m) => m.brandId === manufacturerId), [options.motorcycles, manufacturerId]);
  const mfrName = manufacturers.find((m) => m.id === manufacturerId)?.name ?? "";
  const status = w.status ?? "NEEDS_VERIFICATION";
  const sourceType = w.sourceType ?? "MANUAL";
  const sourceUrl = w.sourceUrl ?? "";

  async function addManufacturer() {
    setAdding(true);
    setAddError(null);
    try {
      const r = await createManufacturerAction(newName);
      if (!r.ok) {
        setAddError(r.fieldErrors?.name?.[0] ?? r.error);
        return;
      }
      setManufacturers((list) => [...list, r.data].sort((a, b) => a.name.localeCompare(b.name)));
      setValue("manufacturerId", r.data.id, { shouldDirty: true, shouldValidate: true });
      setValue("motorcycleId", "", { shouldDirty: true });
      toast.success(`Manufacturer “${r.data.name}” added`);
      setAddOpen(false);
      setNewName("");
    } catch {
      setAddError("Something went wrong. Please try again.");
    } finally {
      setAdding(false);
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    setSaving(true);
    setFormError(null);
    try {
      const r = await saveFitmentAction(id, values);
      if (!r.ok) {
        setFormError({ message: r.error, duplicateId: "duplicateId" in r ? r.duplicateId : undefined });
        applyServerErrors(setError, r.fieldErrors);
        toast.error(r.error);
        return;
      }
      if (!id) {
        toast.success("Record created");
        router.push(`/admin/powertronic/${r.data.id}`);
        return;
      }
      toast.success(r.data.changes ? `Saved · ${r.data.changes} change${r.data.changes === 1 ? "" : "s"} recorded` : "No changes to save");
      reset({ ...getValues(), changeNote: "" });
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  });

  const switchRow = (name: "mrpConfirmed" | "priceApproved" | "isActive", label: string, hint: string, disabled?: boolean) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className={`flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm ${disabled ? "opacity-60" : ""}`}>
          <span>
            {label}
            <span className="block text-xs text-text-muted">{hint}</span>
            {errors[name]?.message && <span className="block text-xs text-danger">{errors[name]?.message}</span>}
          </span>
          <Switch checked={field.value} onCheckedChange={field.onChange} disabled={disabled} aria-label={label} />
        </label>
      )}
    />
  );

  const previewMrpConfirmedAt = w.mrpConfirmed ? (initialMrpConfirmedAt ?? new Date().toISOString()) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
      <div className="min-w-0 space-y-5">
        {formError && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              {formError.message}
              {formError.duplicateId && (
                <>
                  {" — "}
                  <Link href={`/admin/powertronic/${formError.duplicateId}`} className="font-medium underline">
                    open the existing record
                  </Link>
                </>
              )}
            </span>
          </div>
        )}

        <Section title="Motorcycle" description="Exactly as the source lists it. Rows are never merged; similar rows are flagged as possible duplicates.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Manufacturer" required error={errors.manufacturerId?.message}>
              <div className="flex gap-2">
                <Controller
                  control={control}
                  name="manufacturerId"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? ""}
                      onValueChange={(v) => {
                        field.onChange(v);
                        setValue("motorcycleId", "", { shouldDirty: true });
                      }}
                    >
                      <SelectTrigger className="w-full min-w-0" aria-label="Manufacturer" aria-invalid={!!errors.manufacturerId}>
                        <SelectValue placeholder="Choose manufacturer" />
                      </SelectTrigger>
                      <SelectContent>
                        {manufacturers.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <Button type="button" variant="outline" size="icon" aria-label="Add manufacturer" title="Add manufacturer" onClick={() => setAddOpen(true)}>
                  <Plus />
                </Button>
              </div>
            </Field>
            <Field label="Model name (exact text)" htmlFor="f-model" required error={errors.modelName?.message}>
              <Input id="f-model" {...register("modelName")} aria-invalid={!!errors.modelName} placeholder="e.g. Himalayan 411 EFI (BS6)" />
            </Field>
            <Field label="Variant" htmlFor="f-variant" error={errors.variant?.message}>
              <Input id="f-variant" {...register("variant")} placeholder="Optional" />
            </Field>
            <Field label="Year label (exact text)" htmlFor="f-years" required error={errors.yearLabel?.message}>
              <Input id="f-years" {...register("yearLabel")} aria-invalid={!!errors.yearLabel} placeholder="e.g. 2019–2024 & 2025" />
              <YearPreview label={w.yearLabel ?? ""} />
            </Field>
            <Field label="ECU version" htmlFor="f-ecu" error={errors.ecuVersion?.message}>
              <Input id="f-ecu" {...register("ecuVersion")} placeholder="Optional" />
            </Field>
            <Field label="Linked Shop by Bike model" error={errors.motorcycleId?.message} hint={manufacturerId && bikes.length === 0 ? "No Shop by Bike models for this manufacturer yet." : "Optional — links this record to the Shop by Bike page."}>
              <Controller
                control={control}
                name="motorcycleId"
                render={({ field }) => (
                  <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)} disabled={!manufacturerId}>
                    <SelectTrigger className="w-full" aria-label="Linked Shop by Bike model">
                      <SelectValue placeholder="Not linked" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Not linked</SelectItem>
                      {bikes.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.model} ({b.yearFrom}–{b.yearTo ?? "now"}){b.isActive ? "" : " · inactive"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
        </Section>

        <Section title="Pricing" description={isAdmin ? "The Onespot price is shown to customers only when approved. The reference MRP is shown only once confirmed." : "Pricing is managed by admins. You can update the reference MRP; a changed MRP loses its confirmation."}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reference MRP (₹, from the source)" htmlFor="f-mrp" error={errors.referenceMrp?.message}>
              <Input id="f-mrp" type="number" inputMode="numeric" min={0} step={1} {...register("referenceMrp", nullableNumberField)} aria-invalid={!!errors.referenceMrp} />
            </Field>
            {switchRow("mrpConfirmed", "MRP confirmed", isAdmin ? "Confirmed against an official source" : "Admin only", !isAdmin)}
            <Field label="Onespot selling price (₹)" htmlFor="f-price" error={errors.onespotPrice?.message} hint={!isAdmin ? "Admin only" : w.onespotPrice ? formatINR(Number(w.onespotPrice)) : undefined}>
              <Input id="f-price" type="number" inputMode="numeric" min={1} step={1} readOnly={!isAdmin} className={!isAdmin ? "opacity-60" : undefined} {...register("onespotPrice", nullableNumberField)} aria-invalid={!!errors.onespotPrice} />
            </Field>
            {switchRow("priceApproved", "Price approved", isAdmin ? "Customers see the Onespot price" : "Admin only", !isAdmin)}
          </div>
        </Section>

        <Section title="Verification & source" description="Officially verified needs an official Race Dynamics / PowerTRONIC page, or a written manufacturer confirmation described in the source reference.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status" required error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(v) => {
                      field.onChange(v);
                      // auto-fill the verification date on a new verification; undo it if the choice is reverted
                      if (initial.status !== "OFFICIALLY_VERIFIED") {
                        setValue("lastVerifiedAt", v === "OFFICIALLY_VERIFIED" ? todayInput() : initial.lastVerifiedAt, { shouldDirty: true });
                      }
                    }}
                  >
                    <SelectTrigger className="w-full" aria-label="Status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FITMENT_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {FITMENT_STATUS_LABEL[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Source type" required error={errors.sourceType?.message}>
              <Controller
                control={control}
                name="sourceType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full" aria-label="Source type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FITMENT_SOURCE_TYPES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {FITMENT_SOURCE_LABEL[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field
              label="Source URL"
              htmlFor="f-url"
              error={errors.sourceUrl?.message}
              hint={
                status === "OFFICIALLY_VERIFIED" && sourceType === "OFFICIAL_WEBSITE"
                  ? isOfficialSourceUrl(sourceUrl)
                    ? "Official source ✓"
                    : "Required: a page on racedynamics.com or powertronicecu.com"
                  : undefined
              }
            >
              <Input id="f-url" type="url" placeholder="https://racedynamics.com/…" {...register("sourceUrl")} aria-invalid={!!errors.sourceUrl} />
            </Field>
            <Field label="Last verified" htmlFor="f-verified" error={errors.lastVerifiedAt?.message} hint="Set automatically when the status becomes Officially verified.">
              <Input id="f-verified" type="date" {...register("lastVerifiedAt")} />
            </Field>
          </div>
          <Field label="Source reference" htmlFor="f-sref" error={errors.sourceRef?.message} hint="Which document/page/confirmation this record comes from.">
            <Textarea id="f-sref" rows={2} {...register("sourceRef")} />
          </Field>
        </Section>

        <Section title="Notes & visibility">
          <Field label="Admin notes (internal)" htmlFor="f-notes" error={errors.adminNotes?.message}>
            <Textarea id="f-notes" rows={3} {...register("adminNotes")} />
          </Field>
          {switchRow("isActive", "Active", "Inactive records are hidden from customers")}
          <Field label="Reason for this change (optional)" htmlFor="f-change" error={errors.changeNote?.message} hint="Saved with each change in the history.">
            <Input id="f-change" {...register("changeNote")} maxLength={300} />
          </Field>
        </Section>

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-line bg-card/95 px-4 py-3 shadow-[var(--admin-shadow)] backdrop-blur">
          {isDirty && <span className="mr-auto text-xs text-warning">Unsaved changes</span>}
          <Button asChild variant="ghost">
            <Link href="/admin/powertronic">Back to list</Link>
          </Button>
          <Button type="submit" variant="brand" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} {id ? "Save changes" : "Create record"}
          </Button>
        </div>
      </div>

      <aside className="min-w-0 space-y-5">
        <section className="rounded-xl bg-card shadow-[var(--admin-shadow)] lg:sticky lg:top-4">
          <div className="border-b border-border px-4 py-3">
            <h3 className="font-heading text-sm font-semibold">What customers see</h3>
            <p className="mt-0.5 text-xs text-text-muted">Live preview of the storefront rules for this record.</p>
          </div>
          <div className="p-4">
            <CustomerPreview
              input={{
                status,
                isActive: w.isActive ?? true,
                lastVerifiedAt: w.lastVerifiedAt || null,
                onespotPrice: w.onespotPrice ?? null,
                priceApproved: w.priceApproved ?? false,
                referenceMrp: w.referenceMrp ?? null,
                mrpConfirmedAt: previewMrpConfirmedAt,
                modelLine: [mfrName, w.modelName, w.variant, w.yearLabel].filter(Boolean).join(" · ") || "New record",
              }}
            />
          </div>
        </section>
        {side}
      </aside>

      <Dialog open={addOpen} onOpenChange={(o) => !adding && setAddOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add manufacturer</DialogTitle>
            <DialogDescription>Creates a motorcycle manufacturer (also used by Shop by Bike). Check the list first — names must be unique.</DialogDescription>
          </DialogHeader>
          <Field label="Manufacturer name" htmlFor="new-mfr" required error={addError ?? undefined}>
            <Input
              id="new-mfr"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addManufacturer();
                }
              }}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)} disabled={adding}>
              Cancel
            </Button>
            <Button type="button" variant="brand" onClick={() => void addManufacturer()} disabled={adding || newName.trim().length < 2}>
              {adding && <Loader2 className="animate-spin" />} Add manufacturer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
