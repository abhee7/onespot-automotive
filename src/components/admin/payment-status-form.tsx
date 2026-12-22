"use client";

import { useState } from "react";
import { updatePaymentStatusAction } from "@/actions/admin/orders";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAYMENT_STATUSES } from "@/validations/admin";
import { ConfirmDialog } from "./confirm-dialog";
import { useServerAction } from "./use-server-action";

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

const EFFECT: Record<string, string> = {
  PAID: "The order is recorded as paid in full. Only do this once the money has reached you.",
  REFUNDED: "The order is recorded as refunded. Nothing is paid back by this site: make the refund yourself first.",
};

/** Records a payment the owner arranged with the customer; it does not move any money. */
export function PaymentStatusForm({ orderId, orderNumber, total, current, canRefund }: { orderId: string; orderNumber: string; total: string; current: string; canRefund: boolean }) {
  const [next, setNext] = useState(current);
  const [asking, setAsking] = useState(false);
  const { run, pending } = useServerAction();
  const refund = next === "REFUNDED";

  function save() {
    run(() => updatePaymentStatusAction({ orderId, paymentStatus: next }), {
      success: `Payment recorded as ${label(next).toLowerCase()}`,
      onSuccess: () => setAsking(false),
      onError: () => setAsking(false),
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={next} onValueChange={setNext} disabled={pending}>
        <SelectTrigger className="w-44" aria-label="Payment status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAYMENT_STATUSES.map((s) => (
            <SelectItem key={s} value={s} disabled={s === "REFUNDED" && !canRefund && current !== "REFUNDED"}>
              {label(s)}
              {s === "REFUNDED" && !canRefund ? " (Admin only)" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="brand" size="sm" disabled={pending || next === current} onClick={() => setAsking(true)}>
        {pending ? "Saving…" : "Update payment"}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={refund ? `Record a refund for ${orderNumber}?` : `Record ${orderNumber} as ${label(next).toLowerCase()}?`}
        description={
          <>
            <span className="block">
              Payment status changes from {label(current).toLowerCase()} to {label(next).toLowerCase()} for an order of {total}.
            </span>
            <span className="block">{EFFECT[next] ?? "This only changes the record; no money moves."}</span>
          </>
        }
        confirmLabel={refund ? "Record refund" : "Update payment"}
        danger={refund}
        typeToConfirm={refund ? orderNumber : undefined}
        typeLabel={refund ? `Type the order number ${orderNumber} to confirm` : undefined}
        busy={pending}
        onConfirm={save}
      />
    </div>
  );
}
