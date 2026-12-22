"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { checkProductUniqueAction, createProductAction, updateProductAction } from "@/actions/admin/products";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { discountPercent, slugify } from "@/lib/format";
import { productSchema, type ProductInput } from "@/validations/admin";
import { ChipInput, Field, Section, StringListEditor, applyServerErrors, nullableNumberField, numberField } from "./form-bits";
import { CompatibilityPicker, type BikeOption } from "./compat-picker";
import { ImageListEditor } from "./image-tools";
import { UploadImagesButton } from "./product-panels";
import { runConfirmed } from "./reauth";

/** What this person may change; controls they may not use are disabled but still send the stored value. */
export type ProductRights = { content: boolean; edit: boolean; stock: boolean; publish: boolean; /** PowerTRONIC or FuelX listing without approver rights */ locked: boolean; /** may mark fitment verified */ verify?: boolean };
const ALL_RIGHTS: ProductRights = { content: true, edit: true, stock: true, publish: true, locked: false };

type Options = {
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  motorcycles: BikeOption[];
};

const blank = undefined as unknown as number;

const EMPTY: ProductInput = {
  name: "",
  slug: "",
  sku: "",
  categoryId: "",
  brandId: "",
  price: blank,
  compareAtPrice: null,
  stock: 0,
  lowStockThreshold: 5,
  shortDescription: "",
  description: "",
  specs: [],
  features: [],
  tags: [],
  isFeatured: false,
  isActive: true,
  images: [],
  compatibility: [],
};

export type ProductFormPanels = {
  /** Rendered above the form columns (status & publish). */
  top?: React.ReactNode;
  /** Rendered under Basic information (variants editor). */
  afterBasic?: React.ReactNode;
  /** Replaces the inline Pricing section on existing products. */
  pricing?: React.ReactNode;
  /** Rendered at the bottom of the right column (provenance). */
  side?: React.ReactNode;
  /** Rendered full-width under the columns (price history). */
  bottom?: React.ReactNode;
};

export function ProductForm({
  initial,
  options,
  panels,
  imageUpload,
  stockFromVariants = false,
  rights = ALL_RIGHTS,
}: {
  initial?: ProductInput & { id: string };
  options: Options;
  panels?: ProductFormPanels;
  imageUpload?: { authorized: number; cloudinary: boolean };
  /** The product has variants: stock is edited per variant, so the stock field is shown read-only. */
  stockFromVariants?: boolean;
  rights?: ProductRights;
}) {
  const may = {
    content: rights.content && !rights.locked,
    edit: rights.edit && !rights.locked,
    threshold: rights.edit,
    stock: rights.stock,
    active: rights.publish && !rights.locked,
  };
  const canSave = rights.content || rights.edit || rights.stock || rights.publish;
  const router = useRouter();
  const id = initial?.id;
  const [saving, setSaving] = useState(false);
  // what the stock field was loaded with; not `initial.stock`, which a refresh updates while the field keeps its old value
  const [openedStock, setOpenedStock] = useState(initial?.stock ?? 0);
  const [slugTouched, setSlugTouched] = useState(!!initial);

  const form = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: initial ?? EMPTY, // extra `id` key is stripped by the zod schema
  });
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    getValues,
    formState: { errors },
  } = form;

  const specs = useFieldArray({ control, name: "specs" });
  const price = useWatch({ control, name: "price" });
  const compareAt = useWatch({ control, name: "compareAtPrice" });
  const discount = discountPercent(Number(price) || 0, compareAt ?? null);
  const nameReg = register("name");

  async function checkUnique(field: "slug" | "sku") {
    const v = getValues(field).trim();
    if (!v) return;
    try {
      const r = await runConfirmed(() => checkProductUniqueAction(field, v, id));
      if (!r.available) setError(field, { type: "server", message: `This ${field === "sku" ? "SKU" : "slug"} is already used by another product` });
      else if (errors[field]?.type === "server") clearErrors(field);
    } catch {
      /* ignore — server re-validates on save */
    }
  }

  const onSubmit = handleSubmit(
    async (values) => {
      setSaving(true);
      try {
        const res = await runConfirmed(() => (id ? updateProductAction(id, values, openedStock) : createProductAction(values)));
        if (res.ok) {
          toast.success(id ? "Product saved" : "Product created as a Draft — set pricing and publish from the product page");
          if (id) {
            router.push("/admin/products");
          } else if ("data" in res) {
            router.push(`/admin/products/${(res.data as { id: string }).id}`);
          }
          router.refresh();
        } else {
          toast.error(res.error);
          applyServerErrors(setError, res.fieldErrors);
          // the admin has now been told the current stock, so the next save is compared with that
          if (id && res.stockNow?.[id] !== undefined) setOpenedStock(res.stockNow[id]);
        }
      } catch {
        toast.error("Something went wrong. Please try again.");
      } finally {
        setSaving(false);
      }
    },
    () => toast.error("Please fix the highlighted fields."),
  );


  return (
    // not a <form>: the pricing / variants / publish panels live inside this layout and have their own save buttons
    <div className="space-y-5 pb-20">
      {panels?.top}
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Section title="Basic information">
            <Field label="Product name" htmlFor="name" required error={errors.name?.message}>
              <Input
                id="name"
                readOnly={!may.content}
                {...nameReg}
                onChange={(e) => {
                  void nameReg.onChange(e);
                  if (!slugTouched) setValue("slug", slugify(e.target.value), { shouldValidate: false });
                }}
                aria-invalid={!!errors.name}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Slug (URL)" htmlFor="slug" required error={errors.slug?.message} hint="Auto-generated from the name; editable.">
                <Input
                  id="slug"
                  readOnly={!may.edit}
                  {...register("slug", {
                    onChange: () => setSlugTouched(true),
                    onBlur: () => checkUnique("slug"),
                  })}
                  aria-invalid={!!errors.slug}
                />
              </Field>
              <Field label="SKU" htmlFor="sku" required error={errors.sku?.message}>
                <Input id="sku" readOnly={!may.edit} {...register("sku", { onBlur: () => checkUnique("sku") })} aria-invalid={!!errors.sku} />
              </Field>
            </div>
            <Field label="Short description" htmlFor="shortDescription" required error={errors.shortDescription?.message}>
              <Textarea id="shortDescription" readOnly={!may.content} rows={2} {...register("shortDescription")} aria-invalid={!!errors.shortDescription} />
            </Field>
            <Field label="Full description" htmlFor="description" required error={errors.description?.message}>
              <Textarea id="description" readOnly={!may.content} rows={7} {...register("description")} aria-invalid={!!errors.description} />
            </Field>
            {rights.locked && <p className="text-xs text-text-muted">This is a PowerTRONIC or FuelX listing: its texts, images and fitment follow the motorcycle record and only an admin changes them here.</p>}
            {!rights.locked && !rights.content && <p className="text-xs text-text-muted">Your role can see these details but not change them.</p>}
          </Section>

          {panels?.afterBasic}

          <Section title="Images" description="The first image is the primary image shown in listings. Only images uploaded to Onespot storage are shown on the storefront.">
            <fieldset disabled={!may.content} className="min-w-0 disabled:opacity-70">
              <Controller control={control} name="images" render={({ field }) => <ImageListEditor value={field.value} onChange={field.onChange} folder="products" max={40} />} />
            </fieldset>
            {id && imageUpload && may.content && <UploadImagesButton productId={id} authorized={imageUpload.authorized} cloudinary={imageUpload.cloudinary} />}
            {errors.images && <p className="text-xs text-danger">Check the image URLs — {(errors.images as { message?: string }).message ?? "one or more images are invalid"}.</p>}
          </Section>

          <Section title="Specifications" description="Label / value rows shown on the product page.">
            <fieldset disabled={!may.content} className="min-w-0 space-y-2 disabled:opacity-70">
              {specs.fields.map((f, i) => (
                <div key={f.id} className="flex gap-2">
                  <Input placeholder="Label (e.g. Material)" aria-label={`Spec ${i + 1} label`} {...register(`specs.${i}.label`)} aria-invalid={!!errors.specs?.[i]?.label} />
                  <Input placeholder="Value" aria-label={`Spec ${i + 1} value`} {...register(`specs.${i}.value`)} aria-invalid={!!errors.specs?.[i]?.value} />
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove spec" onClick={() => specs.remove(i)}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              {errors.specs && <p className="text-xs text-danger">Every spec needs a label and a value.</p>}
              <Button type="button" variant="outline" size="sm" onClick={() => specs.append({ label: "", value: "" })}>
                <Plus /> Add spec
              </Button>
            </fieldset>
          </Section>

          <Section title="Features & tags">
            <fieldset disabled={!may.content} className="min-w-0 space-y-4 disabled:opacity-70">
            <Field label="Key features">
              <Controller control={control} name="features" render={({ field }) => <StringListEditor value={field.value} onChange={field.onChange} placeholder="e.g. DOT-certified shell" addLabel="Add feature" />} />
            </Field>
            <Field label="Tags" hint="Press Enter to add.">
              <Controller control={control} name="tags" render={({ field }) => <ChipInput value={field.value} onChange={field.onChange} />} />
            </Field>
            </fieldset>
          </Section>

          <Section title="Compatible motorcycles" description="Imported rows show their source evidence and must be verified by an admin. New manual rows are saved unverified unless you tick Verified fit. Leave years blank for all years of a model.">
            <fieldset disabled={!may.edit} className="min-w-0 disabled:opacity-70">
              <Controller control={control} name="compatibility" render={({ field }) => <CompatibilityPicker value={field.value} onChange={field.onChange} bikes={options.motorcycles} canVerify={rights.verify ?? true} />} />
            </fieldset>
            {errors.compatibility?.message && <p className="text-xs text-danger">{errors.compatibility.message}</p>}
            {options.motorcycles.length === 0 && (
              <p className="text-xs text-text-muted">
                No motorcycles yet. <Link href="/admin/motorcycles" className="text-brand hover:underline">Add motorcycles first</Link>.
              </p>
            )}
          </Section>
        </div>

        <div className="space-y-5">
          <Section title="Visibility">
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    Active <span className="block text-xs text-text-muted">Visible on the storefront</span>
                  </span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} disabled={!may.active} aria-label="Active" />
                </label>
              )}
            />
            <Controller
              control={control}
              name="isFeatured"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    Featured <span className="block text-xs text-text-muted">Shown in featured sections</span>
                  </span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} disabled={!may.threshold} aria-label="Featured" />
                </label>
              )}
            />
          </Section>

          <Section title="Organisation">
            <fieldset disabled={!may.edit} className="min-w-0 space-y-4 disabled:opacity-70">
            <Field label="Category" required error={errors.categoryId?.message}>
              <Controller
                control={control}
                name="categoryId"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full" aria-label="Category" aria-invalid={!!errors.categoryId}>
                      <SelectValue placeholder="Choose category…" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Brand (optional)">
              <Controller
                control={control}
                name="brandId"
                render={({ field }) => (
                  <Select value={field.value || "none"} onValueChange={(v) => field.onChange(v === "none" ? "" : v)}>
                    <SelectTrigger className="w-full" aria-label="Brand">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No brand</SelectItem>
                      {options.brands.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            </fieldset>
          </Section>

          {id ? (
            panels?.pricing
          ) : (
          <Section title="Pricing (₹)" description="New products start as a Draft. Approve the price and publish from the product page.">
            <Field label="Price" htmlFor="price" required error={errors.price?.message}>
              <Input id="price" type="number" min={0} inputMode="numeric" {...register("price", numberField)} aria-invalid={!!errors.price} />
            </Field>
            <Field
              label="Compare-at price"
              htmlFor="compareAtPrice"
              error={errors.compareAtPrice?.message}
              hint={discount ? <span className="font-medium text-success">Discount shown: {discount}% off</span> : "Original price; leave empty for no discount."}
            >
              <Input id="compareAtPrice" type="number" min={0} inputMode="numeric" {...register("compareAtPrice", nullableNumberField)} aria-invalid={!!errors.compareAtPrice} />
            </Field>
          </Section>
          )}

          <Section title="Inventory">
            {stockFromVariants ? (
              <Field label="Stock quantity" htmlFor="stock" hint="This product is sold per variant: set stock in the Variants section or on the Inventory page. This is the total of its active variants.">
                <Input id="stock" type="number" value={initial?.stock ?? 0} readOnly disabled />
              </Field>
            ) : (
              <Field label="Stock quantity" htmlFor="stock" required error={errors.stock?.message} hint={id ? "Changing this writes an inventory log entry." : undefined}>
                <Input id="stock" type="number" min={0} inputMode="numeric" readOnly={!may.stock} {...register("stock", numberField)} aria-invalid={!!errors.stock} />
              </Field>
            )}
            <Field label="Low-stock threshold" htmlFor="lowStockThreshold" required error={errors.lowStockThreshold?.message}>
              <Input id="lowStockThreshold" type="number" min={0} inputMode="numeric" readOnly={!may.threshold} {...register("lowStockThreshold", numberField)} aria-invalid={!!errors.lowStockThreshold} />
            </Field>
          </Section>
          {panels?.side}
        </div>
      </div>

      {panels?.bottom}

      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur md:left-0 lg:left-60">
        <Button asChild variant="ghost">
          <Link href="/admin/products">Cancel</Link>
        </Button>
        <Button type="button" variant="brand" disabled={saving || !canSave} onClick={() => void onSubmit()}>
          {saving && <Loader2 className="animate-spin" />} {id ? "Save changes" : "Create product"}
        </Button>
      </div>
    </div>
  );
}





