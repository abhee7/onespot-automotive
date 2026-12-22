"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Cpu, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { deleteBrandAction, saveBrandAction } from "@/actions/admin/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/format";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { brandSchema, type BrandInput } from "@/validations/admin";
import { ActiveBadge, EmptyRow, Pill, TableCard } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { Field, applyServerErrors } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { ImageUrlField } from "./image-tools";
import { runConfirmed } from "./reauth";

type Item = BrandInput & { id: string; products: number };
const EMPTY: BrandInput = { name: "", slug: "", description: "", logoUrl: "", website: "", country: "", sortOrder: 0, isSample: false, isActive: true };

/** Logo preview on white (most brand logos are dark artwork). */
function LogoTile({ src, name }: { src: string; name: string }) {
  if (!src) return <span className="flex h-10 w-20 items-center justify-center rounded-sm border border-dashed border-line text-[10px] uppercase text-text-muted">No logo</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={`${name} logo`} className="h-10 w-20 rounded-sm bg-white object-contain p-1" loading="lazy" />
  );
}

export function BrandsManager({ items, canDelete = true }: { items: Item[]; canDelete?: boolean }) {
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
  } = useForm<BrandInput>({ resolver: zodResolver(brandSchema), defaultValues: EMPTY });
  const nameReg = register("name");

  function openFor(item: Item | null) {
    setEditing(item);
    setSlugTouched(!!item);
    reset(
      item
        ? { name: item.name, slug: item.slug, description: item.description, logoUrl: item.logoUrl, website: item.website, country: item.country, sortOrder: item.sortOrder, isSample: item.isSample, isActive: item.isActive }
        : { ...EMPTY, sortOrder: items.reduce((m, b) => Math.max(m, b.sortOrder), 0) + 10 },
    );
    setOpen(true);
  }

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await runConfirmed(() => saveBrandAction(editing?.id ?? null, values));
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
          <Plus /> New brand
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Logo</TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Order</TableHead>
              <TableHead>Country</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={8} message="No brands yet." />}
            {items.map((b) => (
              <TableRow key={b.id}>
                <TableCell>
                  <LogoTile src={b.logoUrl} name={b.name} />
                </TableCell>
                <TableCell>
                  <p className="font-medium">{b.name}</p>
                  <p className="font-mono text-xs text-text-muted">{b.slug}</p>
                  {b.slug === POWERTRONIC.brandSlug && (
                    <Link href="/admin/powertronic" className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                      <Cpu className="size-3" /> PowerTRONIC compatibility
                    </Link>
                  )}
                </TableCell>
                <TableCell className="text-right font-mono text-xs">{b.sortOrder}</TableCell>
                <TableCell className="text-text-muted">{b.country || "—"}</TableCell>
                <TableCell className="text-right">{b.products}</TableCell>
                <TableCell>{b.isSample ? <Pill tone="amber">Sample brand</Pill> : <Pill tone="green">Brand we deal in</Pill>}</TableCell>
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
                        action={deleteBrandAction.bind(null, b.id)}
                        title={`Delete brand “${b.name}”?`}
                        description={b.products > 0 ? `${b.products} product(s) will be kept but will no longer have a brand. This cannot be undone.` : "This cannot be undone."}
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

      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Edit brand" : "New brand"} onSubmit={submit} submitting={saving} wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="b-name" required error={errors.name?.message}>
            <Input
              id="b-name"
              {...nameReg}
              onChange={(e) => {
                void nameReg.onChange(e);
                if (!slugTouched) setValue("slug", slugify(e.target.value));
              }}
              aria-invalid={!!errors.name}
            />
          </Field>
          <Field label="Slug" htmlFor="b-slug" required error={errors.slug?.message}>
            <Input id="b-slug" {...register("slug", { onChange: () => setSlugTouched(true) })} aria-invalid={!!errors.slug} />
          </Field>
          <Field label="Country" htmlFor="b-country" error={errors.country?.message}>
            <Input id="b-country" {...register("country")} />
          </Field>
          <Field label="Display order" htmlFor="b-order" error={errors.sortOrder?.message}>
            <Input id="b-order" type="number" min={0} step={1} {...register("sortOrder", { valueAsNumber: true })} aria-invalid={!!errors.sortOrder} />
          </Field>
          <Field label="Official website" htmlFor="b-web" error={errors.website?.message}>
            <Input id="b-web" type="url" placeholder="https://" {...register("website")} aria-invalid={!!errors.website} />
          </Field>
        </div>
        <p className="text-xs text-text-muted">Lower numbers appear first in “Brands we deal in” and on /brands. Brands without a logo are hidden from the public logo wall.</p>
        <Field label="Description" htmlFor="b-desc" error={errors.description?.message}>
          <Textarea id="b-desc" rows={3} {...register("description")} />
        </Field>
        <Field label="Logo" error={errors.logoUrl?.message}>
          <Controller control={control} name="logoUrl" render={({ field }) => <ImageUrlField value={field.value} onChange={field.onChange} folder="brand" />} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Controller
            control={control}
            name="isSample"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm">
                <span>
                  Sample brand <span className="block text-xs text-text-muted">Not a verified partner</span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm">
                Active <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
        </div>
      </FormDialog>
    </>
  );
}


