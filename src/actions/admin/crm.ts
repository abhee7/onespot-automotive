"use server";

import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { customerSchema, enquiryUpdateSchema, type CustomerInput, type EnquiryUpdateInput } from "@/validations/admin";
import { fail, invalidId, validId, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin } from "./revalidate";

export async function updateCustomerAction(id: string, input: CustomerInput): Promise<AdminResult> {
  const me = await requirePermission("customers.edit");
  if (!validId(id)) return invalidId();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  try {
    const before = await db.customer.findUnique({ where: { id }, select: { name: true, phone: true, notes: true } });
    if (!before) return fail("Customer not found.");
    const after = { name: d.name, phone: nn(d.phone), notes: nn(d.notes) };
    await db.customer.update({ where: { id }, data: after });
    const fields = (Object.keys(after) as (keyof typeof after)[]).filter((k) => before[k] !== after[k]);
    // field names only: the values are personal data
    if (fields.length) await audit({ action: "CUSTOMER_UPDATE", actor: me, entity: "Customer", entityId: id, summary: `Customer details edited: ${fields.join(", ")}`, data: { fields } });
  } catch (e) {
    await reportUnexpected("updateCustomerAction", e);
    return fail("Customer not found.");
  }
  revalidateAdmin("/admin/customers", `/admin/customers/${id}`);
  return { ok: true };
}

export async function updateEnquiryAction(id: string, input: EnquiryUpdateInput): Promise<AdminResult> {
  const me = await requirePermission("enquiries.manage");
  if (!validId(id)) return invalidId();
  const parsed = enquiryUpdateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const saved = await db.enquiry.update({ where: { id }, data: { status: parsed.data.status, adminNote: nn(parsed.data.adminNote) }, select: { status: true } });
    await audit({ action: "ENQUIRY_UPDATE", actor: me, entity: "Enquiry", entityId: id, summary: `Enquiry set to ${saved.status}`, data: { fields: ["status", "adminNote"], status: saved.status } });
  } catch (e) {
    await reportUnexpected("updateEnquiryAction", e);
    return fail("Enquiry not found.");
  }
  revalidateAdmin("/admin", "/admin/enquiries");
  return { ok: true };
}

export async function deleteEnquiryAction(id: string): Promise<AdminResult> {
  const me = await requirePermission("enquiries.manage");
  if (!validId(id)) return invalidId();
  try {
    await db.$transaction(async (tx) => {
      const e = await tx.enquiry.delete({ where: { id }, select: { type: true, status: true } });
      await audit({ action: "ENQUIRY_DELETE", actor: me, severity: "WARNING", entity: "Enquiry", entityId: id, summary: `Deleted a ${e.type.toLowerCase()} enquiry (${e.status})` }, tx);
    });
  } catch (e) {
    await reportUnexpected("deleteEnquiryAction", e);
    return fail("Could not delete this enquiry.");
  }
  revalidateAdmin("/admin", "/admin/enquiries", "/admin/customers");
  return { ok: true };
}
