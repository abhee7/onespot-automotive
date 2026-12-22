"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, CloudUpload, Loader2, Pencil, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteImageAction, setImagePermissionAction, updateImageMetaAction, uploadImagesAction } from "@/actions/admin/powertronic-images";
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
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "../form-bits";
import { FormDialog } from "../form-dialog";
import { PT_IMAGE_ALT_MAX, PT_PERMISSION_NOTE_MAX, PT_PERMISSION_NOTE_MIN, type ProductImageTypeValue } from "@/validations/powertronic-images";
import { IMAGE_TYPES, IMAGE_TYPE_LABEL, uploadErrorLines } from "./images-ui";
import { runConfirmed } from "../reauth";

export type ImageActionRow = {
  id: string;
  productName: string;
  alt: string;
  sortOrder: number;
  imageType: string | null;
  permission: string;
};

type FieldErrors = Record<string, string[] | undefined> | undefined;

/** Runs one action at a time for a row; keeps the error inline (and toasts the outcome). */
function useRowAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>(undefined);
  const [done, setDone] = useState<string | null>(null);

  function run<T>(key: string, fn: () => Promise<AdminResult<T>>, opts: { success: string | ((r: Extract<AdminResult<T>, { ok: true }>) => string); onSuccess?: () => void }) {
    setBusy(key);
    setError(null);
    setFieldErrors(undefined);
    setDone(null);
    start(async () => {
      try {
        const r = await runConfirmed(() => fn());
        if (r.ok) {
          const msg = typeof opts.success === "function" ? opts.success(r as Extract<AdminResult<T>, { ok: true }>) : opts.success;
          toast.success(msg);
          setDone(msg);
          opts.onSuccess?.();
          router.refresh();
        } else {
          setError(r.error);
          setFieldErrors(r.fieldErrors);
          toast.error(r.error);
        }
      } catch {
        const msg = "Something went wrong. Please try again.";
        setError(msg);
        toast.error(msg);
      } finally {
        setBusy(null);
      }
    });
  }

  function reset() {
    setError(null);
    setFieldErrors(undefined);
  }

  return { run, reset, pending, busy, error, fieldErrors, done };
}

function InlineError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-2.5 py-1.5 text-xs text-danger">
      {error}
    </p>
  );
}

/** Confirm dialog for revoke / delete / upload. Children are optional extra inputs. */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  destructive,
  pending,
  error,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  destructive?: boolean;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-text-muted">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <InlineError error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant={destructive ? "destructive" : "brand"} disabled={pending} onClick={onConfirm}>
            {pending && <Loader2 className="animate-spin" />} {pending ? pendingLabel : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type Dialog = null | "edit" | "authorise" | "upload" | "revoke" | "delete";

export function ImageRowActions({ image, isAdmin, canEdit }: { image: ImageActionRow; isAdmin: boolean; canEdit: boolean }) {
  const a = useRowAction();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  const [alt, setAlt] = useState(image.alt);
  const [sortOrder, setSortOrder] = useState(String(image.sortOrder));
  const [imageType, setImageType] = useState(image.imageType ?? "none");

  const p = image.permission;
  const label = `${image.productName} image #${image.sortOrder}`;
  const close = () => setDialog(null);

  function openDialog(d: Exclude<Dialog, null>) {
    a.reset();
    if (d === "edit") {
      setAlt(image.alt);
      setSortOrder(String(image.sortOrder));
      setImageType(image.imageType ?? "none");
    }
    if (d === "authorise") setEvidence("");
    if (d === "revoke") setReason("");
    setDialog(d);
  }

  function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(sortOrder);
    a.run(
      "edit",
      () =>
        updateImageMetaAction(image.id, {
          alt,
          sortOrder: sortOrder.trim() === "" || !Number.isFinite(n) ? Number.NaN : n,
          imageType: imageType === "none" ? null : (imageType as ProductImageTypeValue),
        }),
      { success: "Image details saved", onSuccess: close },
    );
  }

  function submitAuthorise(e: React.FormEvent) {
    e.preventDefault();
    a.run("authorise", () => setImagePermissionAction(image.id, "AUTHORIZED", evidence), { success: "Permission recorded – image authorised", onSuccess: close });
  }

  const fe = (k: string) => a.fieldErrors?.[k]?.[0];
  // with field errors shown next to their inputs, skip the generic "Please fix the highlighted fields" line
  const formError = a.fieldErrors && Object.values(a.fieldErrors).some((v) => v?.length) ? null : a.error;

  if (!isAdmin && !canEdit) return <p className="text-xs text-text-muted">Read only</p>;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {canEdit && (
          <Button variant="outline" size="sm" onClick={() => openDialog("edit")} disabled={a.pending} aria-label={`Edit details of ${label}`}>
            <Pencil /> Edit
          </Button>
        )}
        {isAdmin && p === "AWAITING_PERMISSION" && (
          <Button variant="brand" size="sm" onClick={() => openDialog("authorise")} disabled={a.pending} aria-label={`Authorise ${label}`}>
            <ShieldCheck /> Authorise
          </Button>
        )}
        {isAdmin && p === "AUTHORIZED" && (
          <Button variant="brand" size="sm" onClick={() => openDialog("upload")} disabled={a.pending} aria-label={`Upload ${label} to Cloudinary`}>
            {a.busy === "upload" ? <Loader2 className="animate-spin" /> : <CloudUpload />} Upload
          </Button>
        )}
        {isAdmin && (p === "AUTHORIZED" || p === "UPLOADED") && (
          <Button variant="outline" size="sm" onClick={() => openDialog("revoke")} disabled={a.pending} aria-label={`Revoke permission for ${label}`}>
            <ShieldOff /> Revoke
          </Button>
        )}
        {isAdmin && p !== "UPLOADED" && (
          <Button
            variant="ghost"
            size="sm"
            className="text-text-muted hover:text-danger"
            onClick={() => openDialog("delete")}
            disabled={a.pending}
            aria-label={`Delete ${label}`}
          >
            <Trash2 /> Delete
          </Button>
        )}
      </div>
      {!dialog && <InlineError error={a.error} />}
      {!dialog && !a.error && a.done && (
        <p role="status" className="flex items-center gap-1 text-xs text-success">
          <CheckCircle2 className="size-3.5" /> {a.done}
        </p>
      )}

      <FormDialog
        open={dialog === "edit"}
        onOpenChange={(o) => !o && !a.pending && close()}
        title="Edit image details"
        description={`${label}. Only alt text, position and image type change; the permission state is not affected.`}
        onSubmit={submitEdit}
        submitting={a.busy === "edit"}
        submitLabel="Save details"
      >
        <Field label="Alt text" htmlFor={`alt-${image.id}`} required error={fe("alt")} hint="Describe what the photo shows, for screen readers and search.">
          <Input id={`alt-${image.id}`} value={alt} maxLength={PT_IMAGE_ALT_MAX} onChange={(e) => setAlt(e.target.value)} aria-invalid={!!fe("alt")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Position" htmlFor={`pos-${image.id}`} required error={fe("sortOrder")} hint="0 is shown first.">
            <Input
              id={`pos-${image.id}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={10000}
              step={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              aria-invalid={!!fe("sortOrder")}
            />
          </Field>
          <Field label="Image type" htmlFor={`type-${image.id}`} error={fe("imageType")}>
            <Select value={imageType} onValueChange={setImageType}>
              <SelectTrigger id={`type-${image.id}`} className="w-full">
                <SelectValue placeholder="Not set" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not set</SelectItem>
                {IMAGE_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {IMAGE_TYPE_LABEL[t] ?? t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <InlineError error={dialog === "edit" ? formError : null} />
      </FormDialog>

      <FormDialog
        open={dialog === "authorise"}
        onOpenChange={(o) => !o && !a.pending && close()}
        title="Authorise this image"
        description={`${label}. Record the evidence that Race Dynamics allows Onespot to use this image. Authorising does not publish it — it still has to be uploaded to Cloudinary.`}
        onSubmit={submitAuthorise}
        submitting={a.busy === "authorise"}
        submitLabel="Record permission"
      >
        <Field
          label="Permission evidence"
          htmlFor={`evidence-${image.id}`}
          required
          error={fe("note")}
          hint={`Who granted permission, how and when (at least ${PT_PERMISSION_NOTE_MIN} characters). ${evidence.trim().length}/${PT_PERMISSION_NOTE_MIN}`}
        >
          <Textarea
            id={`evidence-${image.id}`}
            rows={4}
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            placeholder="Who granted permission, how and when — e.g. “Written permission from <name>, Race Dynamics marketing, by email on 2026-12-10”"
            aria-invalid={!!fe("note")}
            maxLength={PT_PERMISSION_NOTE_MAX}
            required
          />
        </Field>
        <InlineError error={dialog === "authorise" ? formError : null} />
      </FormDialog>

      <ConfirmActionDialog
        open={dialog === "upload"}
        onOpenChange={(o) => !o && close()}
        title="Upload this image to Cloudinary?"
        description={
          <>
            <p>The original is downloaded from the manufacturer&apos;s site and stored in Onespot&apos;s Cloudinary account.</p>
            <p>Once uploaded it becomes public wherever this product&apos;s images are shown (the product is still a draft until it is published).</p>
          </>
        }
        confirmLabel="Upload"
        pendingLabel="Uploading…"
        pending={a.busy === "upload"}
        error={dialog === "upload" ? a.error : null}
        onConfirm={() =>
          a.run(
            "upload",
            async () => {
              const r = await runConfirmed(() => uploadImagesAction([image.id]));
              if (r.ok && r.data.uploaded < 1) {
                const lines = uploadErrorLines(r.data.errors);
                return { ok: false as const, error: `Upload failed: ${lines.join("; ") || "the image was not uploaded."}` };
              }
              return r;
            },
            { success: "Image uploaded to Cloudinary", onSuccess: close },
          )
        }
      />

      <ConfirmActionDialog
        open={dialog === "revoke"}
        onOpenChange={(o) => !o && close()}
        title="Revoke permission?"
        description={
          p === "UPLOADED" ? (
            <p>The image goes back to &ldquo;Image permission pending&rdquo; and is no longer shown on the storefront. The Cloudinary copy is not deleted.</p>
          ) : (
            <p>The image goes back to &ldquo;Image permission pending&rdquo; and cannot be uploaded until permission is recorded again.</p>
          )
        }
        confirmLabel="Revoke"
        pendingLabel="Revoking…"
        destructive
        pending={a.busy === "revoke"}
        error={dialog === "revoke" ? a.error : null}
        onConfirm={() => a.run("revoke", () => setImagePermissionAction(image.id, "AWAITING_PERMISSION", reason), { success: "Permission revoked", onSuccess: close })}
      >
        <Field label="Reason (optional)" htmlFor={`reason-${image.id}`} error={dialog === "revoke" ? fe("note") : undefined}>
          <Textarea id={`reason-${image.id}`} rows={2} value={reason} maxLength={PT_PERMISSION_NOTE_MAX} onChange={(e) => setReason(e.target.value)} placeholder="Why is permission being withdrawn?" />
        </Field>
      </ConfirmActionDialog>

      <ConfirmActionDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && close()}
        title="Delete this image record?"
        description={<p>Removes {label} from Onespot&apos;s records. Nothing on the manufacturer&apos;s site is affected. This cannot be undone; re-importing the manifest would add it again.</p>}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        pending={a.busy === "delete"}
        error={dialog === "delete" ? a.error : null}
        onConfirm={() => a.run("delete", () => deleteImageAction(image.id), { success: "Image record deleted", onSuccess: close })}
      />
    </div>
  );
}
