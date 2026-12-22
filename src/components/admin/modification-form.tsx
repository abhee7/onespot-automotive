"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { saveModificationAction } from "@/actions/admin/content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/format";
import { modificationSchema, type ModificationInput } from "@/validations/admin";
import { Field, Section, StringListEditor, applyServerErrors, nullableNumberField, numberField } from "./form-bits";
import { ImageListEditor, ImageUrlField } from "./image-tools";
import { runConfirmed } from "./reauth";

const EMPTY: ModificationInput = {
  title: "",
  slug: "",
  bikeMake: "",
  bikeModel: "",
  buildType: "",
  summary: "",
  description: "",
  coverImage: "",
  partsUsed: [],
  durationDays: null,
  isFeatured: false,
  isPublished: true,
  sortOrder: 0,
  images: [],
};

export function ModificationForm({ initial }: { initial?: ModificationInput & { id: string } }) {
  const router = useRouter();
  const id = initial?.id ?? null;
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<ModificationInput>({ resolver: zodResolver(modificationSchema), defaultValues: initial ?? EMPTY });
  const titleReg = register("title");

  const onSubmit = handleSubmit(
    async (values) => {
      setSaving(true);
      try {
        const res = await runConfirmed(() => saveModificationAction(id, values));
        if (res.ok) {
          toast.success(id ? "Modification saved" : "Modification created");
          router.push("/admin/modifications");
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
    },
    () => toast.error("Please fix the highlighted fields."),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 pb-20">
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Section title="Build details">
            <Field label="Title" htmlFor="title" required error={errors.title?.message}>
              <Input
                id="title"
                {...titleReg}
                onChange={(e) => {
                  void titleReg.onChange(e);
                  if (!slugTouched) setValue("slug", slugify(e.target.value));
                }}
                aria-invalid={!!errors.title}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Slug" htmlFor="slug" required error={errors.slug?.message}>
                <Input id="slug" {...register("slug", { onChange: () => setSlugTouched(true) })} aria-invalid={!!errors.slug} />
              </Field>
              <Field label="Build type" htmlFor="buildType" required error={errors.buildType?.message}>
                <Input id="buildType" placeholder="Touring Build, Cafe Racer…" {...register("buildType")} aria-invalid={!!errors.buildType} />
              </Field>
              <Field label="Bike make" htmlFor="bikeMake" required error={errors.bikeMake?.message}>
                <Input id="bikeMake" {...register("bikeMake")} aria-invalid={!!errors.bikeMake} />
              </Field>
              <Field label="Bike model" htmlFor="bikeModel" required error={errors.bikeModel?.message}>
                <Input id="bikeModel" {...register("bikeModel")} aria-invalid={!!errors.bikeModel} />
              </Field>
            </div>
            <Field label="Summary" htmlFor="summary" required error={errors.summary?.message}>
              <Textarea id="summary" rows={2} {...register("summary")} aria-invalid={!!errors.summary} />
            </Field>
            <Field label="Description" htmlFor="description" required error={errors.description?.message}>
              <Textarea id="description" rows={7} {...register("description")} aria-invalid={!!errors.description} />
            </Field>
          </Section>
          <Section title="Parts used">
            <Controller control={control} name="partsUsed" render={({ field }) => <StringListEditor value={field.value} onChange={field.onChange} placeholder="e.g. Crash guard set" addLabel="Add part" />} />
          </Section>
          <Section title="Gallery" description="Additional photos shown on the build page.">
            <Controller control={control} name="images" render={({ field }) => <ImageListEditor value={field.value} onChange={field.onChange} folder="modifications" max={20} />} />
            {errors.images && <p className="text-xs text-danger">One or more gallery images are invalid.</p>}
          </Section>
        </div>
        <div className="space-y-5">
          <Section title="Cover image">
            <Controller control={control} name="coverImage" render={({ field }) => <ImageUrlField value={field.value} onChange={field.onChange} folder="modifications" error={errors.coverImage?.message} />} />
          </Section>
          <Section title="Publishing">
            <Controller
              control={control}
              name="isPublished"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    Published <span className="block text-xs text-text-muted">Visible on the storefront</span>
                  </span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
            <Controller
              control={control}
              name="isFeatured"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 text-sm">
                  Featured <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
            <Field label="Sort order" htmlFor="sortOrder" error={errors.sortOrder?.message}>
              <Input id="sortOrder" type="number" {...register("sortOrder", numberField)} />
            </Field>
            <Field label="Duration (days)" htmlFor="durationDays" error={errors.durationDays?.message}>
              <Input id="durationDays" type="number" min={0} {...register("durationDays", nullableNumberField)} />
            </Field>
          </Section>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:left-60">
        <Button asChild variant="ghost">
          <Link href="/admin/modifications">Cancel</Link>
        </Button>
        <Button type="submit" variant="brand" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />} {id ? "Save changes" : "Create modification"}
        </Button>
      </div>
    </form>
  );
}


