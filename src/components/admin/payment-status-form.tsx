"use client";

import { useState } from "react";
import { updatePaymentStatusAction } from "@/actions/admin/orders";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAYMENT_STATUSES } from "@/validations/admin";
import { useServerAction } from "./use-server-action";

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** Records a payment the owner arranged with the customer; it does not move any money. */
export function PaymentStatusForm({ orderId, current }: { orderId: string; current: string }) {
  const [next, setNext] = useState(current);
  const { run, pending } = useServerAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={next} onValueChange={setNext} disabled={pending}>
        <SelectTrigger className="w-44" aria-label="Payment status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAYMENT_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {label(s)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="brand"
        size="sm"
        disabled={pending || next === current}
        onClick={() => run(() => updatePaymentStatusAction({ orderId, paymentStatus: next }), { success: `Payment recorded as ${label(next).toLowerCase()}` })}
      >
        {pending ? "Saving…" : "Update payment"}
      </Button>
    </div>
  );
}