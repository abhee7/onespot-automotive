import { z } from "zod";
import { COMPLAINT_TYPES, MANUAL_STATUSES, RESOLUTIONS } from "@/lib/complaints/rules";

const indianPhone = z
  .string()
  .trim()
  .regex(/^(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/, "Enter a valid 10-digit Indian mobile number");
const emailField = z.string().trim().toLowerCase().max(120).pipe(z.email("Enter a valid email address"));
const id = z.string().min(1).max(50);

/** Finding an order: its number plus the email or phone number used at checkout. */
export const orderLookupSchema = z.object({
  orderNumber: z.string().trim().min(6, "Enter your order number, e.g. OSA-2026-000123").max(30),
  contact: z.string().trim().min(5, "Enter the email or phone number you used at checkout").max(120),
  /** honeypot */
  website: z.string().max(200).optional().or(z.literal("")),
});
export type OrderLookupInput = z.input<typeof orderLookupSchema>;

export const complaintSchema = z.object({
  type: z.enum(COMPLAINT_TYPES, { message: "Choose what went wrong" }),
  itemIds: z.array(id).max(50).default([]),
  description: z.string().trim().min(20, "Please describe the problem (at least 20 characters)").max(2000),
  contactName: z.string().trim().min(2, "Enter your name").max(80),
  contactPhone: indianPhone,
  contactEmail: emailField.optional().or(z.literal("")),
  /** honeypot */
  website: z.string().max(200).optional().or(z.literal("")),
});
export type ComplaintInput = z.input<typeof complaintSchema>;

// ───────── admin

export const complaintStatusSchema = z.object({
  complaintId: id,
  status: z.enum(MANUAL_STATUSES),
  /** the status the admin saw, so two people cannot overwrite each other without noticing */
  expected: z.string().max(30),
});

export const complaintNoteSchema = z.object({
  complaintId: id,
  body: z.string().trim().min(2, "Write a note").max(2000),
});

export const complaintDecisionSchema = z
  .object({
    complaintId: id,
    decision: z.enum(["APPROVE", "REJECT"]),
    resolution: z.enum(RESOLUTIONS).optional(),
    reason: z.string().trim().min(10, "Record the reason for this decision (at least 10 characters)").max(2000),
    expected: z.string().max(30),
  })
  .refine((d) => d.decision === "REJECT" || !!d.resolution, { message: "Choose the resolution", path: ["resolution"] });

export const manualReviewSchema = z.object({ complaintId: id, needed: z.boolean() });
