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
import { ORDER_STATUSES } from "@/validations/admin";
import { useServerAction } from "./use-server-action";

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export function OrderStatusForm({ orderId, current }: { orderId: string; current: string }) {
  const [next, setNext] = useState(current);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { run, pending } = useServerAction();
  const locked = current === "CANCELLED";

  function save() {
    run(() => updateOrderStatusAction({ orderId, status: next }), {
      success: next === "CANCELLED" ? "Order cancelled" : `Status updated to ${label(next)}`,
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
            {ORDER_STATUSES.map((s) => (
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
          onClick={() => (next === "CANCELLED" ? setConfirmOpen(true) : save())}
        >
          {pending ? "Saving…" : "Update status"}
        </Button>
      </div>
      {locked && <p className="text-xs text-text-muted">Cancelled orders cannot be reopened — items taken from stock were already returned.</p>}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
            <AlertDialogDescription>Items taken from stock are returned and logged in the inventory log; items supplied to order were never taken from it. If the customer has paid, arrange the refund yourself and record it under Payment. A cancelled order cannot be reopened.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep order</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={save}>
              {pending ? "Cancelling…" : "Cancel order"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
