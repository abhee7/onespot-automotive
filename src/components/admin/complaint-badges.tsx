import { COMPLAINT_STATUS_LABELS, COMPLAINT_TYPE_LABELS, type ComplaintStatusKey, type ComplaintTypeKey } from "@/lib/complaints/rules";
import { Pill } from "./common";

const TONE: Record<ComplaintStatusKey, Parameters<typeof Pill>[0]["tone"]> = {
  SUBMITTED: "orange",
  UNDER_REVIEW: "blue",
  AWAITING_CUSTOMER: "amber",
  APPROVED: "green",
  REJECTED: "red",
  RESOLVED: "violet",
  CLOSED: "gray",
};

/** Admin wording: "Submitted" rather than the customer's "Received". */
const ADMIN_LABEL: Partial<Record<ComplaintStatusKey, string>> = { SUBMITTED: "New", AWAITING_CUSTOMER: "Waiting for customer", REJECTED: "Rejected" };

export const complaintStatusLabel = (s: string) => ADMIN_LABEL[s as ComplaintStatusKey] ?? COMPLAINT_STATUS_LABELS[s as ComplaintStatusKey] ?? s;

export function ComplaintStatusBadge({ status }: { status: string }) {
  return <Pill tone={TONE[status as ComplaintStatusKey] ?? "gray"}>{complaintStatusLabel(status)}</Pill>;
}

export function ComplaintTypeBadge({ type }: { type: string }) {
  return <Pill tone="gray">{COMPLAINT_TYPE_LABELS[type as ComplaintTypeKey] ?? type}</Pill>;
}
