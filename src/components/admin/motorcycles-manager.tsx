"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { deleteMotorcycleModelAction, saveMotorcycleModelAction } from "@/actions/admin/motorcycles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { slugify } from "@/lib/format";
import { motorcycleSchema, type MotorcycleInput } from "@/validations/admin";
import { ActiveBadge, EmptyRow, Pill, TableCard } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { FilterBar } from "./filter-bar";
import { Field, applyServerErrors, nullableNumberField, numberField } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { ImageUrlField } from "./image-tools";
import { runConfirmed } from "./reauth";

type Item = MotorcycleInput & { id: string; brandName: string; slug: string; products: number; needsReview?: boolean };
const blank = undefined as unknown as number;
const EMPTY: MotorcycleInput = { brandId: "", model: "", modelSlug: "", yearFrom: blank, yearTo: null, segment: "", engineCc: null, imageUrl: "", isActive: true };

export function yearsLabel(from: number, to: number | null) {
  return `${from}–${to ?? "present"}`;
}

function yearsPreview(from: unknown, to: unknown): string | null {
  if (typeof from !== "number" || Number.isNaN(from)) return null;
  const end = Math.max(from, typeof to === "number" && !Number.isNaN(to) ? to : new Date().getFullYear());
  const years = Array.from({ length: Math.min(end - from + 1, 80) }, (_, i) => end - i);
  return years.length > 6 ? `${years.slice(0, 3).join(", ")} … ${years.slice(-2).join(", ")}` : years.join(", ");
}

export function MotorcyclesManager({ items, brands, segments, canDelete = true }: { items: Item[]; brands: { id: string; name: string }[]; segments: string[]; canDelete?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = useForm<MotorcycleInput>({ resolver: zodResolver(motorcycleSchema), defaultValues: EMPTY });
  const modelReg = register("model");
  const yf = useWatch({ control, name: "yearFrom" });
  const yt = useWatch({ control, name: "yearTo" });
  const preview = yearsPreview(yf, yt);

  function openFor(item: Item | null) {
    setEditing(item);
    setSlugTouched(!!item);
    reset(
      item
        ? { brandId: item.brandId, model: item.model, modelSlug: item.modelSlug, yearFrom: item.yearFrom, yearTo: item.yearTo, segment: item.segment, engineCc: item.engineCc, imageUrl: item.imageUrl, isActive: item.isActive }
        : EMPTY,
    );
    setOpen(true);
  }

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await runConfirmed(() => saveMotorcycleModelAction(editing?.id ?? null, values));
      if (res.ok) {
        toast.success(editing ? "Model updated" : "Model added");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.error);
        applyServerErrors(setError, res.fieldErrors);
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  });

  return (
    <>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <FilterBar
            searchPlaceholder="Search brand or model…"
            filters={[
              { name: "brand", label: "Brand", options: brands.map((b) => ({ value: b.id, label: b.name })) },
              { name: "segment", label: "Segment", options: segments.map((s) => ({ value: s, label: s })) },
              { name: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }, { value: "review", label: "Needs review (imported)" }] },
            ]}
          />
        </div>
        <Button variant="brand" size="sm" onClick={() => openFor(null)}>
          <Plus /> Add model
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Brand</TableHead>
              <TableHead>Model</TableHead>
              <TableHead>Years</TableHead>
              <TableHead>Segment</TableHead>
              <TableHead className="text-right">cc</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Compatible products</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={8} message="No models match. Add a brand first, then its models." />}
            {items.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="text-text-muted">{m.brandName}</TableCell>
                <TableCell className="font-medium">{m.model}</TableCell>
                <TableCell className="whitespace-nowrap text-text-muted">{yearsLabel(m.yearFrom, m.yearTo)}</TableCell>
                <TableCell className="text-text-muted">{m.segment || "—"}</TableCell>
                <TableCell className="text-right">{m.engineCc ?? "—"}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ActiveBadge active={m.isActive} />
                    {m.needsReview && <Pill tone="amber">Needs review — confirm production years</Pill>}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <Link href={`/admin/products?bike=${encodeURIComponent(m.slug)}`} className="text-brand hover:underline">
                    {m.products}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${m.brandName} ${m.model}`} onClick={() => openFor(m)}>
                      <Pencil />
                    </Button>
                    {canDelete && (
                      <ConfirmDelete
                        action={deleteMotorcycleModelAction.bind(null, m.id)}
                        title={`Delete ${m.brandName} ${m.model}?`}
                        description={`This also removes ${m.products} product fitment${m.products === 1 ? "" : "s"} linked to this model. The products themselves are kept. This cannot be undone.`}
                        successMessage="Model deleted"
                      />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Edit model" : "Add model"} onSubmit={submit} submitting={saving} wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Brand" required error={errors.brandId?.message}>
            <Controller
              control={control}
              name="brandId"
              render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full" aria-label="Brand" aria-invalid={!!errors.brandId}>
                    <SelectValue placeholder="Choose brand…" />
                  </SelectTrigger>
                  <SelectContent>
                    {brands.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Model" htmlFor="mm-model" required error={errors.model?.message}>
            <Input
              id="mm-model"
              placeholder="Himalayan 450"
              {...modelReg}
              onChange={(e) => {
                void modelReg.onChange(e);
                if (!slugTouched) setValue("modelSlug", slugify(e.target.value));
              }}
              aria-invalid={!!errors.model}
            />
          </Field>
          <Field label="URL slug" htmlFor="mm-slug" required error={errors.modelSlug?.message} hint="Unique within the brand.">
            <Input id="mm-slug" {...register("modelSlug", { onChange: () => setSlugTouched(true) })} aria-invalid={!!errors.modelSlug} />
          </Field>
          <Field label="Segment" htmlFor="mm-seg" error={errors.segment?.message}>
            <Input id="mm-seg" placeholder="Adventure, Cafe Racer, Naked…" {...register("segment")} />
          </Field>
          <Field label="Production from (year)" htmlFor="mm-from" required error={errors.yearFrom?.message}>
            <Input id="mm-from" type="number" {...register("yearFrom", numberField)} aria-invalid={!!errors.yearFrom} />
          </Field>
          <Field label="Production to (year)" htmlFor="mm-to" error={errors.yearTo?.message} hint="Leave blank if still in production.">
            <Input id="mm-to" type="number" {...register("yearTo", nullableNumberField)} aria-invalid={!!errors.yearTo} />
          </Field>
          <Field label="Engine (cc)" htmlFor="mm-cc" error={errors.engineCc?.message}>
            <Input id="mm-cc" type="number" {...register("engineCc", nullableNumberField)} />
          </Field>
          <Field label="Model years offered (read-only)">
            <p className="flex h-9 items-center rounded-sm border border-line bg-surface-2/40 px-3 text-sm text-text-muted">{preview ?? "Enter the production years"}</p>
          </Field>
        </div>
        <Field label="Image">
          <Controller control={control} name="imageUrl" render={({ field }) => <ImageUrlField value={field.value} onChange={field.onChange} folder="general" />} />
          {errors.imageUrl && <p className="text-xs text-danger">{errors.imageUrl.message}</p>}
        </Field>
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <label className="flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm">
              Active (shown in Shop by Bike) <Switch checked={field.value} onCheckedChange={field.onChange} />
            </label>
          )}
        />
      </FormDialog>
    </>
  );
}

