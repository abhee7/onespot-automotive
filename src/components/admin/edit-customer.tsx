"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { updateCustomerAction } from "@/actions/admin/crm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { customerSchema, type CustomerInput } from "@/validations/admin";
import { Field, applyServerErrors } from "./form-bits";
import { FormDialog } from "./form-dialog";
import { runConfirmed } from "./reauth";

export function EditCustomerButton({ id, initial }: { id: string; initial: CustomerInput }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CustomerInput>({ resolver: zodResolver(customerSchema), defaultValues: initial });

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const res = await runConfirmed(() => updateCustomerAction(id, values));
      if (res.ok) {
        toast.success("Customer updated");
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
          reset(initial);
          setOpen(true);
        }}
      >
        <Pencil /> Edit customer
      </Button>
      <FormDialog open={open} onOpenChange={setOpen} title="Edit customer" description="Email is the customer's identity and cannot be changed here." onSubmit={submit} submitting={saving}>
        <Field label="Name" htmlFor="cu-name" required error={errors.name?.message}>
          <Input id="cu-name" {...register("name")} aria-invalid={!!errors.name} />
        </Field>
        <Field label="Phone" htmlFor="cu-phone" error={errors.phone?.message}>
          <Input id="cu-phone" inputMode="tel" {...register("phone")} aria-invalid={!!errors.phone} />
        </Field>
        <Field label="Internal notes" htmlFor="cu-notes" error={errors.notes?.message}>
          <Textarea id="cu-notes" rows={4} {...register("notes")} />
        </Field>
      </FormDialog>
    </>
  );
}
