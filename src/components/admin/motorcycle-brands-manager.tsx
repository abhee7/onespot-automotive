"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { deleteMotorcycleBrandAction, saveMotorcycleBrandAction } from "@/actions/admin/motorcycles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { slugify } from "@/lib/format";
import { motorcycleBrandSchema, type MotorcycleBrandInput } from "@/validations/admin";
import { ActiveBadge, EmptyRow, TableCard } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { Field, applyServerErrors, numberField } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { runConfirmed } from "./reauth";

type Item = MotorcycleBrandInput & { id: string; models: number };
const EMPTY: MotorcycleBrandInput = { name: "", slug: "", country: "", sortOrder: 0, isActive: true };

export function MotorcycleBrandsManager({ items, canDelete = true }: { items: Item[]; canDelete?: boolean }) {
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
  } = useForm<MotorcycleBrandInput>({ resolver: zodResolver(motorcycleBrandSchema), defaultValues: EMPTY });
  const nameReg = register("name");

  function openFor(item: Item | null) {
    setEditing(item);
    setSlugTouched(!!item);
    reset(item ? { name: item.name, slug: item.slug, country: item.country, sortOrder: item.sortOrder, isActive: item.isActive } : { ...EMPTY, sortOrder: items.length + 1 });
    setOpen(true);
  }

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await runConfirmed(() => saveMotorcycleBrandAction(editing?.id ?? null, values));
      if (res.ok) {
        toast.success(editing ? "Brand updated" : "Brand created");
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
      <div className="mb-4 flex justify-end">
        <Button variant="brand" size="sm" onClick={() => openFor(null)}>
          <Plus /> New motorcycle brand
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Brand</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Country</TableHead>
              <TableHead className="text-right">Models</TableHead>
              <TableHead className="text-right">Order</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={7} message="No motorcycle brands yet." />}
            {items.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.name}</TableCell>
                <TableCell className="font-mono text-xs text-text-muted">{b.slug}</TableCell>
                <TableCell className="text-text-muted">{b.country || "—"}</TableCell>
                <TableCell className="text-right">{b.models}</TableCell>
                <TableCell className="text-right">{b.sortOrder}</TableCell>
                <TableCell>
                  <ActiveBadge active={b.isActive} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${b.name}`} onClick={() => openFor(b)}>
                      <Pencil />
                    </Button>
                    {canDelete && (
                      <ConfirmDelete
                        action={deleteMotorcycleBrandAction.bind(null, b.id)}
                        title={`Delete brand “${b.name}”?`}
                        description={b.models > 0 ? `This brand has ${b.models} model(s) and cannot be deleted until they are removed.` : "This cannot be undone."}
                        successMessage="Brand deleted"
                      />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Edit motorcycle brand" : "New motorcycle brand"} onSubmit={submit} submitting={saving}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="mb-name" required error={errors.name?.message}>
            <Input
              id="mb-name"
              {...nameReg}
              onChange={(e) => {
                void nameReg.onChange(e);
                if (!slugTouched) setValue("slug", slugify(e.target.value));
              }}
              aria-invalid={!!errors.name}
            />
          </Field>
          <Field label="Slug" htmlFor="mb-slug" required error={errors.slug?.message} hint="Used in /shop-by-bike/[brand].">
            <Input id="mb-slug" {...register("slug", { onChange: () => setSlugTouched(true) })} aria-invalid={!!errors.slug} />
          </Field>
          <Field label="Country" htmlFor="mb-country" error={errors.country?.message}>
            <Input id="mb-country" {...register("country")} />
          </Field>
          <Field label="Sort order" htmlFor="mb-sort" error={errors.sortOrder?.message}>
            <Input id="mb-sort" type="number" {...register("sortOrder", numberField)} />
          </Field>
        </div>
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
