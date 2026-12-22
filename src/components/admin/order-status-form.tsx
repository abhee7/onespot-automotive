"use client";

import { useState } from "react";
import { updateOrderStatusAction } from "@/actions/admin/orders";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ORDER_TRANSITIONS, RESTOCKING_STATUSES, type OrderStatus } from "@/validations/admin";
import { useServerAction } from "./use-server-action";

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

const CONFIRM: Partial<Record<OrderStatus, { title: string; body: string; action: string; busy: string; done: string }>> = {
  CANCELLED: {
    title: "Cancel this order?",
    body: "Items taken from stock are returned and logged in the inventory log; items supplied to order were never taken from it. If the customer has paid, arrange the refund yourself and record it under Payment. A cancelled order cannot be reopened.",
    action: "Cancel order",
    busy: "Cancelling…",
    done: "Order cancelled",
  },
  RETURNED: {
    title: "Mark this order as returned?",
    body: "Only do this once the goods are back in the shop. Items taken from stock are put back and logged as a return; items supplied to order were never taken from it. If the customer has paid, arrange the refund yourself and record it under Payment. A returned order cannot be reopened.",
    action: "Mark returned",
    busy: "Saving…",
    done: "Order marked as returned",
  },
};

export function OrderStatusForm({ orderId, current }: { orderId: string; current: string }) {
  const [next, setNext] = useState(current);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { run, pending } = useServerAction();
  const allowed = ORDER_TRANSITIONS[current as OrderStatus] ?? [];
  const locked = allowed.length === 0;
  const confirm = CONFIRM[next as OrderStatus];

  function save() {
    run(() => updateOrderStatusAction({ orderId, status: next }), {
      success: confirm?.done ?? `Status updated to ${label(next)}`,
      onSuccess: () => setConfirmOpen(false),
      onError: () => setConfirmOpen(false),
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={next} onValueChange={setNext} disabled={locked || pending}>
          <SelectTrigger className="w-44" aria-label="Order status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[current, ...allowed].map((s) => (
              <SelectItem key={s} value={s}>
                {label(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="brand"
          size="sm"
          disabled={locked || pending || next === current}
          onClick={() => (RESTOCKING_STATUSES.includes(next as OrderStatus) ? setConfirmOpen(true) : save())}
        >
          {pending ? "Saving…" : "Update status"}
        </Button>
      </div>
      {locked && <p className="text-xs text-text-muted">{label(current)} orders cannot be reopened — items taken from stock were already returned.</p>}
      {(current === "SHIPPED" || current === "DELIVERED") && (
        <p className="text-xs text-text-muted">A shipped order can no longer be cancelled. If the goods come back, mark it Returned to put the stock back.</p>
      )}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep order</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={save}>
              {pending ? confirm?.busy : confirm?.action}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
