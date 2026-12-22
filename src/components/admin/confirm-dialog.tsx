"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Controlled confirmation in the same style as ConfirmDelete. Say exactly what will happen in `description`.
 * `typeToConfirm`: the button stays off until this text is typed (for the most serious changes).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  danger,
  busy,
  typeToConfirm,
  typeLabel,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  typeToConfirm?: string;
  typeLabel?: string;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  const [typed, setTyped] = useState("");
  const matches = !typeToConfirm || typed.trim().toLowerCase() === typeToConfirm.trim().toLowerCase();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        if (!o) setTyped("");
        onOpenChange(o);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {typeToConfirm && (
          <div className="space-y-1.5">
            <Label htmlFor="confirm-type" className="text-xs font-medium text-text-muted">
              {typeLabel ?? `Type ${typeToConfirm} to confirm`}
            </Label>
            <Input id="confirm-type" autoComplete="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button
            variant={danger ? "destructive" : "brand"}
            disabled={busy || !matches}
            onClick={() => {
              setTyped("");
              onConfirm();
            }}
          >
            {busy && <Loader2 className="animate-spin" />} {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** A confirmation that holds a pending choice until the person answers. */
export function usePendingConfirm<T>() {
  const [pending, setPending] = useState<T | null>(null);
  return { pending, ask: (v: T) => setPending(v), close: () => setPending(null), open: pending !== null };
}
