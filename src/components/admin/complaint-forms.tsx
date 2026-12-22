"use client";

import { useState } from "react";
import { addComplaintNoteAction, decideComplaintAction, setComplaintStatusAction, setManualReviewAction } from "@/actions/admin/complaints";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DAMAGE_REPORT_HOURS } from "@/content/policies";
import { RESOLUTIONS, RESOLUTION_LABELS, STATUS_TRANSITIONS, MANUAL_STATUSES, type ComplaintStatusKey, type ResolutionKey } from "@/lib/complaints/rules";
import { complaintStatusLabel } from "./complaint-badges";
import { useServerAction } from "./use-server-action";

export function ComplaintStatusForm({ complaintId, current }: { complaintId: string; current: string }) {
  const allowed = (STATUS_TRANSITIONS[current as ComplaintStatusKey] ?? []).filter((s) => (MANUAL_STATUSES as readonly string[]).includes(s));
  const [next, setNext] = useState<string>(allowed[0] ?? current);
  const { run, pending } = useServerAction();
  if (!allowed.length) return <p className="text-xs text-text-muted">No manual status change is possible from here.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={next} onValueChange={setNext} disabled={pending}>
        <SelectTrigger className="w-52" aria-label="New status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {allowed.map((s) => (
            <SelectItem key={s} value={s}>
              {complaintStatusLabel(s)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button size="sm" variant="brand" disabled={pending} onClick={() => run(() => setComplaintStatusAction({ complaintId, status: next, expected: current }), { success: `Status set to ${complaintStatusLabel(next)}` })}>
        {pending ? "Saving…" : "Update status"}
      </Button>
    </div>
  );
}

export function ComplaintNoteForm({ complaintId }: { complaintId: string }) {
  const [body, setBody] = useState("");
  const { run, pending } = useServerAction();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addComplaintNoteAction({ complaintId, body }), { success: "Note added", onSuccess: () => setBody("") });
      }}
    >
      <Label htmlFor="complaint-note" className="sr-only">
        Internal note
      </Label>
      <Textarea id="complaint-note" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Visible to staff only, never to the customer" />
      <Button type="submit" size="sm" variant="outline" disabled={pending || body.trim().length < 2}>
        {pending ? "Saving…" : "Add note"}
      </Button>
    </form>
  );
}

export function ComplaintDecisionForm({ complaintId, current, reportedLate }: { complaintId: string; current: string; reportedLate: boolean }) {
  const [decision, setDecision] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [resolution, setResolution] = useState<ResolutionKey>("REPLACEMENT");
  const [reason, setReason] = useState("");
  const { run, pending } = useServerAction();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => decideComplaintAction({ complaintId, decision, resolution: decision === "APPROVE" ? resolution : undefined, reason, expected: current }), {
          success: decision === "APPROVE" ? "Report approved" : "Report rejected",
          onSuccess: () => setReason(""),
        });
      }}
    >
      <div className="flex gap-2" role="radiogroup" aria-label="Decision">
        {(["APPROVE", "REJECT"] as const).map((d) => (
          <Button key={d} type="button" size="sm" role="radio" aria-checked={decision === d} variant={decision === d ? (d === "APPROVE" ? "brand" : "destructive") : "outline"} onClick={() => setDecision(d)}>
            {d === "APPROVE" ? "Approve" : "Reject"}
          </Button>
        ))}
      </div>
      {decision === "APPROVE" && (
        <div className="space-y-1.5">
          <Label htmlFor="complaint-resolution">Resolution</Label>
          <Select value={resolution} onValueChange={(v) => setResolution(v as ResolutionKey)}>
            <SelectTrigger id="complaint-resolution" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESOLUTIONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {RESOLUTION_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {resolution === "REFUND" && (
            <p className="text-xs text-text-muted">This records the decision only. Refund the money yourself and record it under the order&apos;s Payment.</p>
          )}
        </div>
      )}
      {decision === "REJECT" && reportedLate && (
        <p className="rounded-md border border-warning/40 bg-warning/10 p-2 text-xs">
          Reported after {DAMAGE_REPORT_HOURS} hours. Lateness alone is not a reason to reject: decide on the evidence and the customer&apos;s legal rights.
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="complaint-reason">Reason (kept in the record)</Label>
        <Textarea id="complaint-reason" rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <Button type="submit" size="sm" variant={decision === "APPROVE" ? "brand" : "destructive"} disabled={pending || reason.trim().length < 10}>
        {pending ? "Saving…" : decision === "APPROVE" ? "Record approval" : "Record rejection"}
      </Button>
      <p className="text-xs text-text-muted">You will be asked to confirm it is you.</p>
    </form>
  );
}

export function ManualReviewToggle({ complaintId, needed }: { complaintId: string; needed: boolean }) {
  const { run, pending } = useServerAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setManualReviewAction({ complaintId, needed: !needed }), { success: needed ? "Flag cleared" : "Flagged for manual review" })}>
      {needed ? "Clear manual review flag" : "Flag for manual or statutory review"}
    </Button>
  );
}
