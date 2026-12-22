"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CornerDownRight, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { deleteCategoryAction, saveCategoryAction } from "@/actions/admin/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/format";
import { cn } from "@/lib/utils";
import { categorySchema, type CategoryInput } from "@/validations/admin";
import { ActiveBadge, EmptyRow, TableCard, Thumb } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { Field, applyServerErrors, numberField } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { ImageUrlField } from "./image-tools";
import { runConfirmed } from "./reauth";

type Item = CategoryInput & { id: string; parentName: string | null; products: number; childProducts: number; children: number };
const EMPTY: CategoryInput = { name: "", slug: "", tagline: "", description: "", imageUrl: "", sortOrder: 0, isActive: true, parentId: "" };

// Pinned to the right edge so Edit and Delete stay reachable when the table scrolls sideways on narrow screens.
const STICKY_ACTIONS = "sticky right-0 z-10 bg-card text-right shadow-[-8px_0_8px_-8px_rgb(0_0_0/0.15)]";

function deleteNote(c: Item): string {
  if (c.products > 0) return `This category has ${c.products} product(s) and cannot be deleted until they are moved or removed.`;
  if (c.children > 0) return "This category has subcategories and cannot be deleted until they are moved or removed.";
  return "This cannot be undone.";
}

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
  const mainCategories = items.filter((c) => !c.parentId);
  const isHiddenByParent = (c: Item) => !!c.parentId && c.isActive && !items.find((p) => p.id === c.parentId)?.isActive;

  function openFor(item: Item | null) {
    setEditing(item);
    setSlugTouched(!!item);
    reset(item ? { name: item.name, slug: item.slug, tagline: item.tagline, description: item.description, imageUrl: item.imageUrl, sortOrder: item.sortOrder, isActive: item.isActive, parentId: item.parentId } : { ...EMPTY, sortOrder: mainCategories.length + 1 });
    setOpen(true);
  }

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await runConfirmed(() => saveCategoryAction(editing?.id ?? null, values));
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
              <TableHead className={STICKY_ACTIONS}>Actions</TableHead>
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
                  <div className={cn("flex items-start gap-2", c.parentId && "pl-4")}>
                    {c.parentId && <CornerDownRight className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden="true" />}
                    <div className="min-w-0">
                      <p className="font-medium">
                        {c.parentName && <span className="sr-only">Subcategory of {c.parentName}: </span>}
                        {c.name}
                      </p>
                      {c.tagline && <p className="max-w-64 truncate text-xs text-text-muted">{c.tagline}</p>}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs text-text-muted">{c.slug}</TableCell>
                <TableCell className="text-right">
                  {c.products + c.childProducts}
                  {c.childProducts > 0 && <p className="whitespace-nowrap text-xs text-text-muted">{c.childProducts} in subcategories</p>}
                </TableCell>
                <TableCell className="text-right">{c.sortOrder}</TableCell>
                <TableCell>
                  <ActiveBadge active={c.isActive} />
                  {isHiddenByParent(c) && <p className="whitespace-nowrap text-xs text-text-muted">Hidden: {c.parentName} is inactive</p>}
                </TableCell>
                <TableCell className={STICKY_ACTIONS}>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.name}`} onClick={() => openFor(c)}>
                      <Pencil />
                    </Button>
                    <ConfirmDelete
                      action={deleteCategoryAction.bind(null, c.id)}
                      title={`Delete category “${c.name}”?`}
                      description={deleteNote(c)}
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
        <Field
          label="Parent category"
          htmlFor="c-parent"
          error={errors.parentId?.message}
          hint={editing && editing.children > 0 ? "This category has subcategories, so it must stay a main category." : "Leave as main category to list it on the home page, in the footer and under Categories."}
        >
          <Controller
            control={control}
            name="parentId"
            render={({ field }) => (
              <Select value={field.value || "none"} onValueChange={(v) => field.onChange(v === "none" ? "" : v)} disabled={!!editing && editing.children > 0}>
                <SelectTrigger id="c-parent" className="w-full" aria-invalid={!!errors.parentId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (main category)</SelectItem>
                  {mainCategories
                    .filter((p) => p.id !== editing?.id)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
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


