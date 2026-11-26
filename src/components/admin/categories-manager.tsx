"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { deleteCategoryAction, saveCategoryAction } from "@/actions/admin/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/format";
import { categorySchema, type CategoryInput } from "@/validations/admin";
import { ActiveBadge, EmptyRow, TableCard, Thumb } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { Field, applyServerErrors, numberField } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { ImageUrlField } from "./image-tools";

type Item = CategoryInput & { id: string; products: number };
const EMPTY: CategoryInput = { name: "", slug: "", tagline: "", description: "", imageUrl: "", sortOrder: 0, isActive: true };

export function CategoriesManager({ items }: { items: Item[] }) {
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
  } = useForm<CategoryInput>({ resolver: zodResolver(categorySchema), defaultValues: EMPTY });
  const nameReg = register("name");

  function openFor(item: Item | null) {
    setEditing(item);
    setSlugTouched(!!item);
    reset(item ? { name: item.name, slug: item.slug, tagline: item.tagline, description: item.description, imageUrl: item.imageUrl, sortOrder: item.sortOrder, isActive: item.isActive } : { ...EMPTY, sortOrder: items.length + 1 });
    setOpen(true);
  }

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await saveCategoryAction(editing?.id ?? null, values);
      if (res.ok) {
        toast.success(editing ? "Category updated" : "Category created");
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
          <Plus /> New category
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14" />
              <TableHead>Name</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead className="text-right">Order</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={7} message="No categories yet." />}
            {items.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Thumb src={c.imageUrl || null} />
                </TableCell>
                <TableCell>
                  <p className="font-medium">{c.name}</p>
                  {c.tagline && <p className="max-w-64 truncate text-xs text-text-muted">{c.tagline}</p>}
                </TableCell>
                <TableCell className="font-mono text-xs text-text-muted">{c.slug}</TableCell>
                <TableCell className="text-right">{c.products}</TableCell>
                <TableCell className="text-right">{c.sortOrder}</TableCell>
                <TableCell>
                  <ActiveBadge active={c.isActive} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.name}`} onClick={() => openFor(c)}>
                      <Pencil />
                    </Button>
                    <ConfirmDelete
                      action={deleteCategoryAction.bind(null, c.id)}
                      title={`Delete category “${c.name}”?`}
                      description={c.products > 0 ? `This category has ${c.products} product(s) and cannot be deleted until they are moved or removed.` : "This cannot be undone."}
                      successMessage="Category deleted"
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Edit category" : "New category"} onSubmit={submit} submitting={saving} wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="c-name" required error={errors.name?.message}>
            <Input
              id="c-name"
              {...nameReg}
              onChange={(e) => {
                void nameReg.onChange(e);
                if (!slugTouched) setValue("slug", slugify(e.target.value));
              }}
              aria-invalid={!!errors.name}
            />
          </Field>
          <Field label="Slug" htmlFor="c-slug" required error={errors.slug?.message}>
            <Input id="c-slug" {...register("slug", { onChange: () => setSlugTouched(true) })} aria-invalid={!!errors.slug} />
          </Field>
        </div>
        <Field label="Tagline" htmlFor="c-tag" error={errors.tagline?.message}>
          <Input id="c-tag" {...register("tagline")} />
        </Field>
        <Field label="Description" htmlFor="c-desc" error={errors.description?.message}>
          <Textarea id="c-desc" rows={3} {...register("description")} />
        </Field>
        <Field label="Image" error={errors.imageUrl?.message}>
          <Controller control={control} name="imageUrl" render={({ field }) => <ImageUrlField value={field.value} onChange={field.onChange} folder="general" />} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sort order" htmlFor="c-sort" error={errors.sortOrder?.message}>
            <Input id="c-sort" type="number" {...register("sortOrder", numberField)} />
          </Field>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 self-end rounded-sm border border-line px-3 py-2 text-sm">
                Active <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
        </div>
      </FormDialog>
    </>
  );
}


