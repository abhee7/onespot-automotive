"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { AdminResult } from "@/actions/admin/result";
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
import { useServerAction } from "./use-server-action";

export function ConfirmDelete({
  action,
  title,
  description,
  successMessage = "Deleted",
  label = "Delete",
  iconOnly = true,
  onDone,
}: {
  action: () => Promise<AdminResult>;
  title: string;
  description: string;
  successMessage?: string;
  label?: string;
  iconOnly?: boolean;
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useServerAction();
  return (
    <>
      {iconOnly ? (
        <Button variant="ghost" size="icon-sm" aria-label={label} title={label} className="text-text-muted hover:text-danger" onClick={() => setOpen(true)}>
          <Trash2 />
        </Button>
      ) : (
        <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
          <Trash2 /> {label}
        </Button>
      )}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                run(action, {
                  success: successMessage,
                  onSuccess: () => {
                    setOpen(false);
                    onDone?.();
                  },
                })
              }
            >
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
