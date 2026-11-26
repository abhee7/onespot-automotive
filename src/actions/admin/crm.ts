"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { customerSchema, enquiryUpdateSchema, type CustomerInput, type EnquiryUpdateInput } from "@/validations/admin";
import { fail, invalidId, validId, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin } from "./revalidate";

const ROLES = ["ADMIN", "STAFF"] as const;

export async function updateCustomerAction(id: string, input: CustomerInput): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  try {
    await db.customer.update({ where: { id }, data: { name: d.name, phone: nn(d.phone), notes: nn(d.notes) } });
  } catch {
    return fail("Customer not found.");
  }
  revalidateAdmin("/admin/customers", `/admin/customers/${id}`);
  return { ok: true };
}

export async function updateEnquiryAction(id: string, input: EnquiryUpdateInput): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const parsed = enquiryUpdateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    await db.enquiry.update({ where: { id }, data: { status: parsed.data.status, adminNote: nn(parsed.data.adminNote) } });
  } catch {
    return fail("Enquiry not found.");
  }
  revalidateAdmin("/admin", "/admin/enquiries");
  return { ok: true };
}

export async function deleteEnquiryAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.enquiry.delete({ where: { id } });
  } catch {
    return fail("Could not delete this enquiry.");
  }
  revalidateAdmin("/admin", "/admin/enquiries", "/admin/customers");
  return { ok: true };
}
