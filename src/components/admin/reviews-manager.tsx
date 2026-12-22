"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Star } from "lucide-react";
import { toast } from "sonner";
import { deleteReviewAction, saveReviewAction, toggleReviewApprovedAction } from "@/actions/admin/content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import { reviewSchema, type ReviewInput } from "@/validations/admin";
import { ActionSwitch } from "./action-switch";
import { EmptyRow, Pill, TableCard } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { Field, applyServerErrors } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { runConfirmed } from "./reauth";

export type ReviewRow = ReviewInput & { id: string; productName: string | null; createdAt: Date };

const EMPTY: ReviewInput = { productId: "", authorName: "", authorCity: "", rating: 5, title: "", body: "", isSample: true, isApproved: true };

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${n} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`size-3.5 ${i <= n ? "fill-brand text-brand" : "text-line"}`} />
      ))}
    </span>
  );
}

export function ReviewsManager({ items, products }: { items: ReviewRow[]; products: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ReviewRow | null>(null);
  const [saving, setSaving] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ReviewInput>({ resolver: zodResolver(reviewSchema), defaultValues: EMPTY });

  function openFor(r: ReviewRow | null) {
    setEditing(r);
    reset(
      r
        ? { productId: r.productId, authorName: r.authorName, authorCity: r.authorCity, rating: r.rating, title: r.title, body: r.body, isSample: r.isSample, isApproved: r.isApproved }
        : EMPTY,
    );
    setOpen(true);
  }

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await runConfirmed(() => saveReviewAction(editing?.id ?? null, values));
      if (res.ok) {
        toast.success(editing ? "Review updated" : "Review created");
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
          <Plus /> New review
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Review</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Approved</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={7} message="No reviews match." />}
            {items.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="max-w-80">
                  <p className="font-medium">
                    {r.authorName}
                    {r.authorCity && <span className="font-normal text-text-muted"> · {r.authorCity}</span>}
                  </p>
                  <p className="truncate text-xs text-text-muted">{r.title ? `${r.title} — ` : ""}{r.body}</p>
                </TableCell>
                <TableCell className="text-text-muted">{r.productName ?? "General"}</TableCell>
                <TableCell>
                  <Stars n={r.rating} />
                </TableCell>
                <TableCell>{r.isSample ? <Pill tone="amber">Sample review</Pill> : <Pill tone="green">Real</Pill>}</TableCell>
                <TableCell>
                  <ActionSwitch checked={r.isApproved} label={`Approve review by ${r.authorName}`} action={toggleReviewApprovedAction.bind(null, r.id)} onMessage="Review approved" offMessage="Review hidden" />
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-text-muted">{formatDate(r.createdAt)}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label="Edit review" onClick={() => openFor(r)}>
                      <Pencil />
                    </Button>
                    <ConfirmDelete action={deleteReviewAction.bind(null, r.id)} title="Delete this review?" description="It will be permanently removed from the store. This cannot be undone." successMessage="Review deleted" />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Edit review" : "New review"} onSubmit={submit} submitting={saving} wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Author name" htmlFor="r-name" required error={errors.authorName?.message}>
            <Input id="r-name" {...register("authorName")} aria-invalid={!!errors.authorName} />
          </Field>
          <Field label="City" htmlFor="r-city" error={errors.authorCity?.message}>
            <Input id="r-city" {...register("authorCity")} />
          </Field>
          <Field label="Product">
            <Controller
              control={control}
              name="productId"
              render={({ field }) => (
                <Select value={field.value || "none"} onValueChange={(v) => field.onChange(v === "none" ? "" : v)}>
                  <SelectTrigger className="w-full" aria-label="Product">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General (no product)</SelectItem>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Rating (1–5)" required error={errors.rating?.message}>
            <Controller
              control={control}
              name="rating"
              render={({ field }) => (
                <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                  <SelectTrigger className="w-full" aria-label="Rating">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[5, 4, 3, 2, 1].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} star{n === 1 ? "" : "s"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        </div>
        <Field label="Title" htmlFor="r-title" error={errors.title?.message}>
          <Input id="r-title" {...register("title")} />
        </Field>
        <Field label="Review text" htmlFor="r-body" required error={errors.body?.message}>
          <Textarea id="r-body" rows={4} {...register("body")} aria-invalid={!!errors.body} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Controller
            control={control}
            name="isSample"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm">
                <span>
                  Sample review <span className="block text-xs text-text-muted">Not from a real customer</span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
          <Controller
            control={control}
            name="isApproved"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm">
                Approved (visible) <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
        </div>
      </FormDialog>
    </>
  );
}
