"use server";

import { revalidatePath } from "next/cache";
import { audit, reportError } from "@/lib/audit";
import { readOrderPass, signOrderPass, signUploadPass } from "@/lib/complaints/token";
import { OPEN_STATUSES, SUPPORT_PASS_EXPIRED, normaliseOrderNumber, type ComplaintStatusKey } from "@/lib/complaints/rules";
import { db } from "@/lib/db";
import { clientIp, overLimit } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { ComplaintError, createComplaint, findOrderForSupport, orderForSupportById, toSupportView, type SupportOrder, type SupportView } from "@/services/complaints/customer";
import { photoStorageAvailable, videoStorageAvailable } from "@/services/complaints/evidence-storage";
import { complaintSchema, orderLookupSchema } from "@/validations/complaints";
import type { ActionResult } from "@/types";

const MIN = 60 * 1000;
const NOT_FOUND = "We couldn't find an order with those details. Check the order number and use the email or phone number you gave at checkout.";
const EXPIRED = SUPPORT_PASS_EXPIRED;

export type SupportLookup = SupportView & { pass: string; uploads: { photos: boolean; videos: boolean } };

async function demoRefused(order: SupportOrder): Promise<boolean> {
  return order.isDemo && !(await getStoreSettings()).demoMode;
}

async function view(order: SupportOrder, since?: number): Promise<SupportLookup> {
  return { ...toSupportView(order), pass: await signOrderPass(order.id, since), uploads: { photos: photoStorageAvailable(), videos: videoStorageAvailable() } };
}

/** Step 1: order number + the email or phone used at checkout. Limited per device and per order number. */
export async function lookupOrderAction(raw: unknown): Promise<ActionResult<SupportLookup>> {
  const parsed = orderLookupSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  if (parsed.data.website) return { ok: false, error: NOT_FOUND };
  const number = normaliseOrderNumber(parsed.data.orderNumber);
  // Per device; per contact (stops trying sequential order numbers against one person's phone or email); per order
  // number (stops guessing the contact for one order), set high enough that a stranger cannot easily lock a customer out.
  const contact = parsed.data.contact.includes("@") ? parsed.data.contact.trim().toLowerCase() : parsed.data.contact.replace(/\D/g, "").slice(-10);
  const [byDevice, byContact, byOrder] = await Promise.all([
    overLimit("support-lookup", await clientIp(), 10, 15 * MIN),
    overLimit("support-lookup-contact", contact, 8, 60 * MIN),
    overLimit("support-lookup-order", number, 30, 60 * MIN),
  ]);
  if (byDevice || byContact || byOrder) return { ok: false, error: "Too many attempts. Please wait a while, or contact us on WhatsApp or by phone." };
  try {
    const order = await findOrderForSupport(db, number, parsed.data.contact);
    if (!order || (await demoRefused(order))) return { ok: false, error: NOT_FOUND };
    return { ok: true, data: await view(order) };
  } catch (e) {
    await reportError("lookupOrderAction", e);
    return { ok: false, error: "We couldn't look up your order right now. Please try again." };
  }
}

/** Reloads the order (after a report or an upload) with the pass from step 1. */
export async function refreshOrderAction(pass: unknown): Promise<ActionResult<SupportLookup>> {
  const p = await readOrderPass(pass);
  if (!p) return { ok: false, error: EXPIRED };
  const order = await orderForSupportById(db, p.orderId);
  if (!order || (await demoRefused(order))) return { ok: false, error: EXPIRED };
  return { ok: true, data: await view(order, p.since) };
}

/** Step 2: the report itself. Returns a pass for uploading its photos and videos. */
export async function submitComplaintAction(pass: unknown, raw: unknown): Promise<ActionResult<{ reference: string; complaintId: string; uploadPass: string }>> {
  const p = await readOrderPass(pass);
  if (!p) return { ok: false, error: EXPIRED };
  const parsed = complaintSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  if (parsed.data.website) return { ok: false, error: "We couldn't send your report. Please try again." };
  if (await overLimit("support-report", await clientIp(), 5, 60 * MIN)) {
    return { ok: false, error: "You have sent several reports already. Please wait a while, or contact us by phone or WhatsApp." };
  }
  try {
    const order = await orderForSupportById(db, p.orderId);
    if (!order || (await demoRefused(order))) return { ok: false, error: EXPIRED };
    const created = await createComplaint(db, order, parsed.data);
    await audit({
      action: "COMPLAINT_CREATE",
      entity: "Complaint",
      entityId: created.id,
      summary: `Problem report ${created.reference} opened for order ${order.orderNumber} by the customer`,
      data: { type: parsed.data.type, items: parsed.data.itemIds.length, reportedLate: created.reportedLate, needsManualReview: created.needsManualReview },
    });
    revalidatePath("/admin", "layout");
    return { ok: true, data: { reference: created.reference, complaintId: created.id, uploadPass: await signUploadPass(order.id, created.id) } };
  } catch (e) {
    if (e instanceof ComplaintError) return { ok: false, error: e.message };
    await reportError("submitComplaintAction", e);
    return { ok: false, error: "We couldn't send your report right now. Please try again, or contact us by phone or WhatsApp." };
  }
}

/** Adding photos to an open report later, from the same order page. */
export async function evidencePassAction(pass: unknown, complaintId: unknown): Promise<ActionResult<{ uploadPass: string }>> {
  const p = await readOrderPass(pass);
  if (!p || typeof complaintId !== "string" || complaintId.length > 50) return { ok: false, error: EXPIRED };
  const c = await db.complaint.findFirst({ where: { id: complaintId, orderId: p.orderId }, select: { id: true, status: true, order: { select: { isDemo: true } } } });
  if (!c || (c.order.isDemo && !(await getStoreSettings()).demoMode)) return { ok: false, error: EXPIRED };
  if (!OPEN_STATUSES.includes(c.status as ComplaintStatusKey)) return { ok: false, error: "This report is closed. Please contact us if you need to send more." };
  return { ok: true, data: { uploadPass: await signUploadPass(p.orderId, c.id) } };
}
