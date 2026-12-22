// Rules for order problem reports. Pure: shared by the server, the admin screens, the storefront and the tests.
import { DAMAGE_REPORT_HOURS } from "@/content/policies";

export const COMPLAINT_TYPES = ["DAMAGED", "DEFECTIVE", "WRONG_ITEM", "MISSING_ITEM", "OTHER"] as const;
export type ComplaintTypeKey = (typeof COMPLAINT_TYPES)[number];

export const COMPLAINT_TYPE_LABELS: Record<ComplaintTypeKey, string> = {
  DAMAGED: "Damaged in delivery",
  DEFECTIVE: "Defective or not working",
  WRONG_ITEM: "Wrong item supplied",
  MISSING_ITEM: "Item missing from the parcel",
  OTHER: "Another delivery or order problem",
};

export const COMPLAINT_STATUSES = ["SUBMITTED", "UNDER_REVIEW", "AWAITING_CUSTOMER", "APPROVED", "REJECTED", "RESOLVED", "CLOSED"] as const;
export type ComplaintStatusKey = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatusKey, string> = {
  SUBMITTED: "Received",
  UNDER_REVIEW: "Under review",
  AWAITING_CUSTOMER: "Waiting for your reply",
  APPROVED: "Approved",
  REJECTED: "Not approved",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

/** Statuses an admin may set by hand. APPROVED and REJECTED are only reached through a recorded decision. */
export const MANUAL_STATUSES = ["UNDER_REVIEW", "AWAITING_CUSTOMER", "RESOLVED", "CLOSED"] as const satisfies readonly ComplaintStatusKey[];

/** Where each status may go by hand. A decided report can only be resolved or closed; a closed one can be reopened for review. */
export const STATUS_TRANSITIONS: Record<ComplaintStatusKey, readonly ComplaintStatusKey[]> = {
  SUBMITTED: ["UNDER_REVIEW", "AWAITING_CUSTOMER", "CLOSED"],
  UNDER_REVIEW: ["AWAITING_CUSTOMER", "CLOSED"],
  AWAITING_CUSTOMER: ["UNDER_REVIEW", "CLOSED"],
  APPROVED: ["RESOLVED", "CLOSED"],
  REJECTED: ["UNDER_REVIEW", "CLOSED"],
  RESOLVED: ["CLOSED"],
  CLOSED: ["UNDER_REVIEW"],
};

/** A decision (approve or reject) can be recorded while the report is still open. Rejected reports can be reviewed again. */
export const DECIDABLE_STATUSES: readonly ComplaintStatusKey[] = ["SUBMITTED", "UNDER_REVIEW", "AWAITING_CUSTOMER"];

/** Still being handled: the customer can add photos and a second report is not opened for the same thing. */
export const OPEN_STATUSES: readonly ComplaintStatusKey[] = ["SUBMITTED", "UNDER_REVIEW", "AWAITING_CUSTOMER", "APPROVED"];

export const RESOLUTIONS = ["REPLACEMENT", "REPAIR", "REFUND", "OTHER"] as const;
export type ResolutionKey = (typeof RESOLUTIONS)[number];
export const RESOLUTION_LABELS: Record<ResolutionKey, string> = {
  REPLACEMENT: "Replacement",
  REPAIR: "Repair",
  REFUND: "Refund",
  OTHER: "Another resolution",
};

/** The answer when an order support pass has expired; the page then looks the order up again by itself. */
export const SUPPORT_PASS_EXPIRED = "This page has been open for a while. Please look up your order again.";

// ───────── evidence limits

export const MAX_PHOTOS = 10;
export const MAX_VIDEOS = 2;
/** After the browser has resized the photo; the server refuses anything bigger (Vercel takes at most 4.5 MB per request). */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 300;
export const VIDEO_FORMATS = ["mp4", "mov", "webm"] as const;
export const PHOTO_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
/** Open reports one order may have at once. */
export const MAX_OPEN_PER_ORDER = 3;

// ───────── timing

const HOUR = 60 * 60 * 1000;

/** Whole hours from delivery to the report, or null when the delivery date was never recorded. */
export function hoursAfterDelivery(deliveredAt: Date | null, reportedAt: Date): number | null {
  if (!deliveredAt) return null;
  return Math.max(0, Math.floor((reportedAt.getTime() - deliveredAt.getTime()) / HOUR));
}

/**
 * Timing flags for a new report. A late report, or one without a recorded delivery, is flagged for a person to review.
 * Nothing here ever rejects a report: the 48 hours are a request to customers, not a cut-off.
 */
export function timingFlags(order: { deliveredAt: Date | null; status: string }, reportedAt: Date): { reportedLate: boolean; needsManualReview: boolean } {
  const hours = hoursAfterDelivery(order.deliveredAt, reportedAt);
  const reportedLate = hours !== null && hours > DAMAGE_REPORT_HOURS;
  const notDelivered = !order.deliveredAt || !["SHIPPED", "DELIVERED"].includes(order.status);
  return { reportedLate, needsManualReview: reportedLate || notDelivered };
}

/**
 * How an order status change moves the recorded delivery time, which the 48-hour guidance counts from. The first
 * delivery is kept; undoing a mistaken "Delivered" (back to Shipped) clears it so the real delivery is recorded later.
 */
export function deliveredAtChange(order: { status: string; deliveredAt: Date | null }, next: string, now = new Date()): { deliveredAt?: Date | null } {
  if (next === "DELIVERED") return order.deliveredAt ? {} : { deliveredAt: now };
  if (order.status === "DELIVERED" && next === "SHIPPED") return { deliveredAt: null };
  return {};
}

/** OSC-2026-7K3Q9P: easy to read out on the phone (no 0/O or 1/I). */
export function complaintReference(at: Date = new Date(), random: () => number = Math.random): string {
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(at);
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(random() * alphabet.length)];
  return `OSC-${year}-${code}`;
}

/** Order numbers as customers type them: any case, spaces around. */
export function normaliseOrderNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}
