"use server";

import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { recentlyAuthenticated, requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { COMPLAINT_STATUS_LABELS, DECIDABLE_STATUSES, RESOLUTION_LABELS, STATUS_TRANSITIONS, type ComplaintStatusKey } from "@/lib/complaints/rules";
import { complaintDecisionSchema, complaintNoteSchema, complaintStatusSchema, manualReviewSchema } from "@/validations/complaints";
import { fail, needsReauth, zodFail, type AdminResult } from "./result";
import { revalidateAdmin } from "./revalidate";

const CHANGED = "This report was changed by someone else a moment ago, so nothing was saved. Refresh the page and try again.";
const paths = (id: string, orderId?: string) => ["/admin", "/admin/complaints", `/admin/complaints/${id}`, ...(orderId ? [`/admin/orders/${orderId}`] : [])];

/** Status changes by hand (review, waiting for the customer, resolved, closed). Approving and rejecting are decisions. */
export async function setComplaintStatusAction(input: unknown): Promise<AdminResult> {
  const me = await requirePermission("complaints.manage");
  const parsed = complaintStatusSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { complaintId, status, expected } = parsed.data;
  const result = await db.$transaction(async (tx) => {
    const c = await tx.complaint.findUnique({
      where: { id: complaintId },
      select: { status: true, reference: true, orderId: true, resolution: true, decisionReason: true, decidedAt: true },
    });
    if (!c) return { r: "NOT_FOUND" as const };
    if (c.status !== expected) return { r: "CHANGED" as const };
    if (!STATUS_TRANSITIONS[c.status as ComplaintStatusKey].includes(status)) return { r: "NOT_ALLOWED" as const };
    // Reopening for review: the earlier decision is kept as an internal note and cleared, so the customer never sees
    // "Under review" next to an old resolution and a new decision can be recorded.
    const reopening = status === "UNDER_REVIEW" && c.decidedAt !== null;
    // undoing a decision is itself a decision
    if (reopening && !can(me.role, "complaints.decide")) return { r: "NEEDS_DECIDE" as const };
    const { count } = await tx.complaint.updateMany({
      where: { id: complaintId, status: c.status },
      data: { status, ...(reopening ? { resolution: null, decisionReason: null, decidedAt: null, decidedById: null } : {}) },
    });
    if (count !== 1) return { r: "CHANGED" as const };
    if (reopening) {
      const previous = `Reopened for review. Previous decision (${COMPLAINT_STATUS_LABELS[c.status as ComplaintStatusKey]}${c.resolution ? `, ${RESOLUTION_LABELS[c.resolution as keyof typeof RESOLUTION_LABELS]}` : ""}): ${c.decisionReason ?? ""}`;
      await tx.complaintNote.create({ data: { complaintId, authorId: me.id, body: previous.slice(0, 2000) } });
    }
    await audit(
      { action: "COMPLAINT_STATUS", actor: me, entity: "Complaint", entityId: complaintId, summary: `${c.reference}: ${COMPLAINT_STATUS_LABELS[c.status as ComplaintStatusKey]} to ${COMPLAINT_STATUS_LABELS[status]}`, data: { from: c.status, to: status } },
      tx,
    );
    return { r: "OK" as const, orderId: c.orderId };
  });
  if (result.r === "NOT_FOUND") return fail("Report not found.");
  if (result.r === "CHANGED") return fail(CHANGED);
  if (result.r === "NOT_ALLOWED") return fail("The report cannot move to that status. Approve or reject it with a recorded decision instead.");
  if (result.r === "NEEDS_DECIDE") return fail("Only an Admin or Super Admin can reopen a report that already has a decision.");
  revalidateAdmin(...paths(complaintId, result.orderId));
  return { ok: true };
}

/** Internal note: staff only, never shown to the customer. The text stays out of the audit log (it may hold personal details). */
export async function addComplaintNoteAction(input: unknown): Promise<AdminResult> {
  const me = await requirePermission("complaints.manage");
  const parsed = complaintNoteSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { complaintId, body } = parsed.data;
  const ok = await db.$transaction(async (tx) => {
    const c = await tx.complaint.findUnique({ where: { id: complaintId }, select: { reference: true } });
    if (!c) return false;
    const note = await tx.complaintNote.create({ data: { complaintId, body, authorId: me.id }, select: { id: true } });
    await audit({ action: "COMPLAINT_NOTE", actor: me, entity: "Complaint", entityId: complaintId, summary: `${c.reference}: internal note added`, data: { noteId: note.id, length: body.length } }, tx);
    return true;
  });
  if (!ok) return fail("Report not found.");
  revalidateAdmin(...paths(complaintId));
  return { ok: true };
}

/**
 * Approve (with a resolution) or reject, always with a recorded reason. Needs complaints.decide and a fresh confirmation
 * of who is signed in. Approving a refund records the decision only: the money is refunded and recorded on the order's
 * payment separately, by someone allowed to record refunds.
 */
export async function decideComplaintAction(input: unknown): Promise<AdminResult> {
  const me = await requirePermission("complaints.decide");
  const parsed = complaintDecisionSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await recentlyAuthenticated())) return needsReauth();
  const { complaintId, decision, resolution, reason, expected } = parsed.data;
  const status = decision === "APPROVE" ? "APPROVED" : "REJECTED";
  const result = await db.$transaction(async (tx) => {
    const c = await tx.complaint.findUnique({ where: { id: complaintId }, select: { status: true, reference: true, orderId: true, reportedLate: true } });
    if (!c) return { r: "NOT_FOUND" as const };
    if (c.status !== expected) return { r: "CHANGED" as const };
    if (!DECIDABLE_STATUSES.includes(c.status as ComplaintStatusKey)) return { r: "DECIDED" as const };
    const { count } = await tx.complaint.updateMany({
      where: { id: complaintId, status: c.status },
      data: { status, resolution: decision === "APPROVE" ? resolution : null, decisionReason: reason, decidedAt: new Date(), decidedById: me.id },
    });
    if (count !== 1) return { r: "CHANGED" as const };
    await audit(
      {
        action: decision === "APPROVE" ? "COMPLAINT_APPROVE" : "COMPLAINT_REJECT",
        actor: me,
        severity: "WARNING",
        entity: "Complaint",
        entityId: complaintId,
        summary: `${c.reference}: ${decision === "APPROVE" ? `approved, resolution ${RESOLUTION_LABELS[resolution!]}` : "rejected"} (reason recorded)`,
        data: { from: c.status, to: status, resolution: resolution ?? null, reportedLate: c.reportedLate, reasonLength: reason.length },
      },
      tx,
    );
    return { r: "OK" as const, orderId: c.orderId };
  });
  if (result.r === "NOT_FOUND") return fail("Report not found.");
  if (result.r === "CHANGED") return fail(CHANGED);
  if (result.r === "DECIDED") return fail("This report already has a decision. Reopen it for review first.");
  revalidateAdmin(...paths(complaintId, result.orderId));
  return { ok: true };
}

export async function setManualReviewAction(input: unknown): Promise<AdminResult> {
  const me = await requirePermission("complaints.manage");
  const parsed = manualReviewSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { complaintId, needed } = parsed.data;
  try {
    const c = await db.complaint.update({ where: { id: complaintId }, data: { needsManualReview: needed }, select: { reference: true } });
    await audit({ action: "COMPLAINT_REVIEW_FLAG", actor: me, entity: "Complaint", entityId: complaintId, summary: `${c.reference}: ${needed ? "flagged for manual or statutory review" : "manual review flag cleared"}` });
  } catch (e) {
    await reportUnexpected("setManualReviewAction", e);
    return fail("Report not found.");
  }
  revalidateAdmin(...paths(complaintId));
  return { ok: true };
}
