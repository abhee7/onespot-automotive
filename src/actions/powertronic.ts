"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { reportError } from "@/lib/audit";
import { clientIp, overLimit } from "@/lib/rate-limit";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { installationEnquirySchema } from "@/components/powertronic/installation-schema";
import type { ActionResult } from "@/types";

const TEN_MIN = 10 * 60 * 1000;

/** PowerTRONIC installation enquiry → Enquiry(type INSTALLATION), linked to the PowerTRONIC product when it exists. */
export async function submitPowertronicEnquiry(raw: unknown): Promise<ActionResult> {
  const parsed = installationEnquirySchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;
  // Honeypot: bots fill every field. Pretend success, store nothing.
  if (d.website) return { ok: true };
  if (await overLimit("pt-enquiry", await clientIp(), 5, TEN_MIN)) {
    return { ok: false, error: "You've sent several enquiries already. Please wait a few minutes, or reach us on WhatsApp." };
  }
  try {
    const [product, customer] = await Promise.all([
      db.product.findUnique({ where: { sku: POWERTRONIC.productSku }, select: { id: true } }),
      d.email ? db.customer.findUnique({ where: { email: d.email }, select: { id: true } }) : null,
    ]);
    await db.enquiry.create({
      data: {
        type: "INSTALLATION",
        name: d.name,
        phone: d.phone,
        email: d.email || null,
        subject: "PowerTRONIC installation",
        bikeModel: d.bike,
        message: d.message || `Please confirm PowerTRONIC compatibility and an installation quote for my ${d.bike}.`,
        productId: product?.id ?? null,
        customerId: customer?.id ?? null,
      },
    });
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    await reportError("submitPowertronicEnquiry", e);
    return { ok: false, error: "We couldn't send your enquiry right now. Please try again or message us on WhatsApp." };
  }
}
