"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { adjustStockAction } from "@/actions/admin/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { stockAdjustSchema, type StockAdjustInput } from "@/validations/admin";
import { Field, applyServerErrors, numberField } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { runConfirmed } from "./reauth";

type VariantStock = { id: string; title: string; stock: number; isActive: boolean };

export function AdjustStockButton({ product }: { product: { id: string; name: string; sku: string; stock: number; variants?: VariantStock[] } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const variants = product.variants ?? [];
  // Products with variants are sold per variant, so stock is adjusted on a variant. A single (usually "Default Title")
  // variant is used without asking; with several, the admin picks one.
  const pickVariant = variants.length > 1;
  const defaults: StockAdjustInput = {
    productId: product.id,
    variantId: variants[0]?.id,
    mode: "delta",
    quantity: undefined as unknown as number,
    reason: "RESTOCK",
    note: "",
  };
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<StockAdjustInput>({ resolver: zodResolver(stockAdjustSchema), defaultValues: defaults });
  const mode = useWatch({ control, name: "mode" });
  const qty = useWatch({ control, name: "quantity" });
  const variantId = useWatch({ control, name: "variantId" });
  const variant = variants.find((v) => v.id === variantId);
  const current = variant ? variant.stock : product.stock;
  const preview = typeof qty === "number" && !Number.isNaN(qty) ? (mode === "set" ? qty : current + qty) : null;
  const label = pickVariant && variant ? `${product.name} (${variant.title})` : product.name;

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await runConfirmed(() => adjustStockAction(values));
      if (res.ok) {
        toast.success(`${label}: stock updated to ${res.data.newStock}`);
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
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          reset(defaults);
          setOpen(true);
        }}
      >
        <SlidersHorizontal /> Adjust stock
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Adjust stock"
        description={pickVariant ? `${product.name} · ${product.sku} · ${product.stock} in stock across ${variants.length} variants` : `${product.name} · ${product.sku} · currently ${current} in stock`}
        onSubmit={submit}
        submitting={saving}
        submitLabel="Update stock"
      >
        {pickVariant && (
          <Field label="Variant" required error={errors.variantId?.message}>
            <Controller
              control={control}
              name="variantId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full" aria-label="Variant">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {variants.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.title} — {v.stock} in stock{v.isActive ? "" : " (inactive)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        )}
        <Controller
          control={control}
          name="mode"
          render={({ field }) => (
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Adjustment type">
              <Button type="button" variant={field.value === "delta" ? "default" : "outline"} onClick={() => field.onChange("delta")}>
                Add / remove (+/−)
              </Button>
              <Button type="button" variant={field.value === "set" ? "default" : "outline"} onClick={() => field.onChange("set")}>
                Set absolute
              </Button>
            </div>
          )}
        />
        <Field
          label={mode === "set" ? "New stock level" : "Change (use a negative number to remove)"}
          htmlFor="adj-qty"
          required
          error={errors.quantity?.message}
          hint={preview != null ? <>Resulting stock{pickVariant && variant ? ` for ${variant.title}` : ""}: <strong className={preview < 0 ? "text-danger" : "text-foreground"}>{preview}</strong></> : undefined}
        >
          <Input id="adj-qty" type="number" inputMode="numeric" {...register("quantity", numberField)} aria-invalid={!!errors.quantity} autoFocus />
        </Field>
        <Field label="Reason">
          <Controller
            control={control}
            name="reason"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="w-full" aria-label="Reason">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RESTOCK">Restock</SelectItem>
                  <SelectItem value="ADJUSTMENT">Adjustment / correction</SelectItem>
                  <SelectItem value="RETURN">Customer return</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field label="Note (optional)" htmlFor="adj-note" error={errors.note?.message}>
          <Textarea id="adj-note" rows={2} {...register("note")} />
        </Field>
      </FormDialog>
    </>
  );
}
