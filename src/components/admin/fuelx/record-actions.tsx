"use client";

// Small actions of one FuelX record (status, archive / show), the duplicate review (both families) and the photo
// permission. The server checks the role and every rule again.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, CheckCheck, CloudUpload, Eye, ListChecks, Loader2, RotateCcw, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { updateAuthorizationAction } from "@/actions/admin/catalogue";
import { reviewDuplicateAction, setFuelxArchivedAction, setFuelxStatusAction, uploadFuelxImagesAction } from "@/actions/admin/fuelx";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FuelxLine } from "@/lib/ecu/families";
import { FITMENT_STATUSES, FITMENT_STATUS_LABEL, type FitmentStatusValue } from "@/lib/powertronic/constants";
import { PERMISSION_NOTE_MIN, PERMISSION_NOTE_MSG } from "@/validations/catalogue";
import { Field } from "../form-bits";
import { FormDialog } from "../form-dialog";
import { Panel } from "../powertronic/ui";
import { runConfirmed } from "../reauth";

type Result = { ok: true; data?: unknown } | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

/** Runs one action, shows its outcome and refreshes the page. Returns the error text, or null when it worked. */
function useRun() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<Result>, done: string): Promise<string | null> {
    setBusy(true);
    try {
      const r = await runConfirmed(() => fn());
      if (!r.ok) {
        const msg = Object.values(r.fieldErrors ?? {}).flat().find(Boolean) ?? r.error;
        toast.error(msg);
        return msg;
      }
      toast.success(done);
      const auto = (r.data as { autoUnpublished?: { reason: string }[] } | undefined)?.autoUnpublished ?? [];
      for (const u of auto) toast.warning(`Listing moved back to draft: ${u.reason}`);
      router.refresh();
      return null;
    } catch {
      toast.error("Something went wrong. Please try again.");
      return "Something went wrong. Please try again.";
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

export function StatusPanel({ id, status, isAdmin, proven }: { id: string; status: FitmentStatusValue; isAdmin: boolean; proven: boolean }) {
  const { busy, run } = useRun();
  const [next, setNext] = useState<FitmentStatusValue>(status);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const locked = !isAdmin && status === "OFFICIALLY_VERIFIED";
  return (
    <Panel title="Compatibility status" description="“Officially verified” needs supporting evidence and is set by an admin.">
      <form
        className="space-y-4 px-4 py-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(await run(() => setFuelxStatusAction(id, { status: next, note: note.trim() }), `Status set to ${FITMENT_STATUS_LABEL[next]}`));
        }}
      >
        <Field label="Status" hint={locked ? "Only an admin can change an officially verified record." : !proven && isAdmin ? "Add proving evidence before choosing Officially verified." : undefined}>
          <Select value={next} onValueChange={(v) => setNext(v as FitmentStatusValue)} disabled={locked}>
            <SelectTrigger className="w-full" aria-label="Compatibility status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FITMENT_STATUSES.map((s) => (
                <SelectItem key={s} value={s} disabled={s === "OFFICIALLY_VERIFIED" && s !== status && (!isAdmin || !proven)}>
                  {FITMENT_STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Note (optional)" htmlFor="st-note" hint="Saved in the change history.">
          <Textarea id="st-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} disabled={locked} />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" size="sm" variant="brand" disabled={busy || locked || next === status}>
          {busy ? <Loader2 className="animate-spin" /> : <ListChecks />} Save status
        </Button>
      </form>
    </Panel>
  );
}

/** A button that opens a dialog with a note. */
function NoteDialog({
  trigger,
  title,
  description,
  noteLabel,
  minNote = 0,
  minMessage = "Add a note",
  submitLabel,
  done,
  action,
}: {
  trigger: { label: string; icon: React.ReactNode; variant?: "outline" | "brand" | "ghost" };
  title: string;
  description: string;
  noteLabel: string;
  minNote?: number;
  minMessage?: string;
  submitLabel: string;
  done: string;
  action: (note: string) => Promise<Result>;
}) {
  const { busy, run } = useRun();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={trigger.variant ?? "outline"}
        onClick={() => {
          setNote("");
          setError(null);
          setOpen(true);
        }}
      >
        {trigger.icon} {trigger.label}
      </Button>
      <FormDialog
        open={open}
        onOpenChange={(o) => !busy && setOpen(o)}
        title={title}
        description={description}
        submitting={busy}
        submitLabel={submitLabel}
        onSubmit={async (e) => {
          e.preventDefault();
          if (note.trim().length < minNote) return setError(minMessage);
          const err = await run(() => action(note.trim()), done);
          setError(err);
          if (!err) setOpen(false);
        }}
      >
        <Field label={noteLabel} htmlFor="nd-note" required={minNote > 0} error={error ?? undefined}>
          <Textarea id="nd-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={!!error} />
        </Field>
      </FormDialog>
    </>
  );
}

/** ADMIN only (the page does not render it for staff). */
export function ArchiveButton({ id, isActive, hasListing }: { id: string; isActive: boolean; hasListing: boolean }) {
  return isActive ? (
    <NoteDialog
      key="archive"
      trigger={{ label: "Archive", icon: <Archive /> }}
      title="Archive this record?"
      description={`Customers no longer see this motorcycle in the FuelX list${hasListing ? ", and its listing is taken off sale" : ""}. Nothing is deleted.`}
      noteLabel="Reason (optional)"
      submitLabel="Archive"
      done="Record archived"
      action={(note) => setFuelxArchivedAction(id, { archived: true, note })}
    />
  ) : (
    <NoteDialog
      key="show"
      trigger={{ label: "Show to customers", icon: <Eye /> }}
      title="Show this record to customers?"
      description={`It appears in the FuelX list according to its status. Unverified records are shown as “To be confirmed”.${hasListing ? " An archived listing becomes a draft; it is not published." : ""}`}
      noteLabel="Note (optional)"
      submitLabel="Show to customers"
      done="Record is shown to customers"
      action={(note) => setFuelxArchivedAction(id, { archived: false, note })}
    />
  );
}

/** ADMIN only. Keeps both records; nothing is merged or deleted. */
export function DuplicateReviewButton({ a, b, reviewed }: { a: string; b: string; reviewed: boolean }) {
  return reviewed ? (
    <NoteDialog
      key="reopen"
      trigger={{ label: "Open again", icon: <RotateCcw />, variant: "ghost" }}
      title="Open this pair again?"
      description="Both records count as possible duplicates again. A published listing of either record goes back to draft until the pair is reviewed."
      noteLabel="Reason (optional)"
      submitLabel="Open again"
      done="Pair opened again"
      action={(note) => reviewDuplicateAction({ a, b, kept: false, note })}
    />
  ) : (
    <NoteDialog
      key="keep"
      trigger={{ label: "Reviewed, keep both", icon: <CheckCheck /> }}
      title="Keep both records?"
      description="Use this when the two records describe different kits or motorcycles. Both stay as they are, and the pair no longer blocks publishing."
      noteLabel="Why both records are correct"
      minNote={5}
      minMessage="Say why both records are correct"
      submitLabel="Keep both"
      done="Marked as reviewed, both kept"
      action={(note) => reviewDuplicateAction({ a, b, kept: true, note })}
    />
  );
}

/** ADMIN only. One permission covers all FuelX photos of the official store. */
export function FuelxPermissionButton({ authorized }: { authorized: boolean }) {
  return (
    <NoteDialog
      key={authorized ? "withdraw" : "record"}
      trigger={authorized ? { label: "Withdraw permission", icon: <ShieldOff /> } : { label: "Record permission", icon: <ShieldCheck />, variant: "brand" }}
      title={authorized ? "Withdraw the permission for FuelX photos?" : "Record the permission for FuelX photos"}
      description={
        authorized
          ? "Photos that are not uploaded yet go back to “Permission pending”. Photos that are already uploaded stay; remove those on the product itself."
          : "Covers the official FuelX Lite, Pro and Pro+ photos. Only do this when Race Dynamics has given written permission. PowerTRONIC photos have their own permission."
      }
      noteLabel={authorized ? "Reason" : "Permission evidence (who granted it, when, how)"}
      minNote={PERMISSION_NOTE_MIN}
      minMessage={PERMISSION_NOTE_MSG}
      submitLabel={authorized ? "Withdraw permission" : "Record permission"}
      done={authorized ? "Permission withdrawn" : "Permission recorded"}
      action={(note) => updateAuthorizationAction({ sourceKey: "race-dynamics", imagesAuthorized: !authorized, note })}
    />
  );
}

export function UploadLineButton({ line, count, disabledReason }: { line: FuelxLine; count: number; disabledReason?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function upload() {
    setBusy(true);
    try {
      const r = await runConfirmed(() => uploadFuelxImagesAction(line));
      if (!r.ok) toast.error(r.error);
      else {
        const d = r.data;
        const msg = `${d.uploaded} of ${d.attempted} photos stored, ${d.reused} share an existing copy, ${d.failed} failed${d.pendingPermission ? `, ${d.pendingPermission} still wait for permission` : ""}`;
        if (d.failed) toast.warning(msg);
        else toast.success(msg);
      }
      router.refresh();
    } catch {
      toast.error("The upload stopped. Run it again to continue.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => void upload()} disabled={busy || count === 0 || !!disabledReason} title={disabledReason}>
      {busy ? <Loader2 className="animate-spin" /> : <CloudUpload />} Upload {count} authorised
    </Button>
  );
}
