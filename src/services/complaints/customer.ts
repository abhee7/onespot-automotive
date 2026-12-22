import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  COMPLAINT_STATUS_LABELS,
  COMPLAINT_TYPE_LABELS,
  DECIDABLE_STATUSES,
  MAX_OPEN_PER_ORDER,
  OPEN_STATUSES,
  RESOLUTION_LABELS,
  complaintReference,
  hoursAfterDelivery,
  normaliseOrderNumber,
  timingFlags,
  type ComplaintStatusKey,
  type ComplaintTypeKey,
  type ResolutionKey,
} from "@/lib/complaints/rules";
import type { complaintSchema } from "@/validations/complaints";
import type { z } from "zod";

// The customer side of problem reports. No Next.js imports, so the actions and the tests share it.

type Db = Pick<PrismaClient, "order" | "complaint" | "$transaction">;

const orderInclude = {
  items: { select: { id: true, productName: true, productSku: true, variantTitle: true, quantity: true, imageUrl: true } },
  complaints: {
    orderBy: { createdAt: "desc" },
    select: { id: true, reference: true, type: true, status: true, resolution: true, createdAt: true, _count: { select: { evidence: true } } },
  },
} satisfies Prisma.OrderInclude;

export type SupportOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const digits = (s: string) => s.replace(/\D/g, "").slice(-10);

/**
 * The order with this number, but only when the email or phone number matches the one used at checkout.
 * The caller answers "not found" the same way in both cases, so the page never reveals which part was wrong.
 */
export async function findOrderForSupport(db: Pick<PrismaClient, "order">, orderNumber: string, contact: string): Promise<SupportOrder | null> {
  const order = await db.order.findUnique({ where: { orderNumber: normaliseOrderNumber(orderNumber) }, include: orderInclude });
  if (!order) return null;
  const c = contact.trim().toLowerCase();
  const byEmail = c.includes("@") && order.shipEmail.toLowerCase() === c;
  const byPhone = !c.includes("@") && digits(c).length === 10 && digits(order.shipPhone) === digits(c);
  return byEmail || byPhone ? order : null;
}

export async function orderForSupportById(db: Pick<PrismaClient, "order">, orderId: string): Promise<SupportOrder | null> {
  return db.order.findUnique({ where: { id: orderId }, include: orderInclude });
}

export type SupportView = {
  orderNumber: string;
  placedAt: string;
  status: string;
  deliveredAt: string | null;
  hoursSinceDelivery: number | null;
  isDemo: boolean;
  items: { id: string; name: string; sku: string; variantTitle: string | null; quantity: number; imageUrl: string | null }[];
  complaints: { id: string; reference: string; type: string; status: string; resolution: string | null; createdAt: string; evidence: number; open: boolean }[];
  canReport: boolean;
};

/** What the customer may see: no address, no internal notes, no decision reasons. */
export function toSupportView(o: SupportOrder, now = new Date()): SupportView {
  const open = o.complaints.filter((c) => OPEN_STATUSES.includes(c.status as ComplaintStatusKey)).length;
  return {
    orderNumber: o.orderNumber,
    placedAt: o.createdAt.toISOString(),
    status: o.status,
    deliveredAt: o.deliveredAt?.toISOString() ?? null,
    hoursSinceDelivery: hoursAfterDelivery(o.deliveredAt, now),
    isDemo: o.isDemo,
    items: o.items.map((i) => ({ id: i.id, name: i.productName, sku: i.productSku, variantTitle: i.variantTitle, quantity: i.quantity, imageUrl: i.imageUrl })),
    complaints: o.complaints.map((c) => ({
      id: c.id,
      reference: c.reference,
      type: COMPLAINT_TYPE_LABELS[c.type as ComplaintTypeKey],
      status: COMPLAINT_STATUS_LABELS[c.status as ComplaintStatusKey],
      // only a decided report shows a resolution
      resolution: c.resolution && !DECIDABLE_STATUSES.includes(c.status as ComplaintStatusKey) ? RESOLUTION_LABELS[c.resolution as ResolutionKey] : null,
      createdAt: c.createdAt.toISOString(),
      evidence: c._count.evidence,
      open: OPEN_STATUSES.includes(c.status as ComplaintStatusKey),
    })),
    canReport: o.status !== "CANCELLED" && open < MAX_OPEN_PER_ORDER,
  };
}

export class ComplaintError extends Error {}

/** Opens a report for one order. Never decides anything: it waits for a person in the admin. */
export async function createComplaint(
  db: Db,
  order: SupportOrder,
  input: z.output<typeof complaintSchema>,
  now = new Date(),
): Promise<{ id: string; reference: string; needsManualReview: boolean; reportedLate: boolean }> {
  if (order.status === "CANCELLED") throw new ComplaintError("This order was cancelled, so there is nothing to report. Please contact us if this is wrong.");
  const ids = new Set(input.itemIds);
  const lines = order.items.filter((i) => ids.has(i.id));
  if (ids.size !== lines.length) throw new ComplaintError("Please choose items from this order only.");
  const flags = timingFlags(order, now);

  return db.$transaction(async (tx) => {
    // counted inside the transaction, with the order row locked, so two quick submissions cannot both pass
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${order.id} FOR UPDATE`;
    const open = await tx.complaint.count({ where: { orderId: order.id, status: { in: [...OPEN_STATUSES] } } });
    if (open >= MAX_OPEN_PER_ORDER) throw new ComplaintError("This order already has several open reports. We will contact you about them; you can add photos to an open report below.");
    // 32^6 possible references: a clash is rare. A failed statement would end the transaction, so look first.
    let reference = complaintReference(now);
    for (let i = 0; i < 3 && (await tx.complaint.findUnique({ where: { reference }, select: { id: true } })); i++) reference = complaintReference(now);
    const created = await tx.complaint.create({
      data: {
        reference,
        orderId: order.id,
        type: input.type,
        description: input.description,
        items: lines.map((l) => ({ orderItemId: l.id, productName: l.productName, productSku: l.productSku, quantity: l.quantity })),
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail || null,
        deliveredAt: order.deliveredAt,
        ...flags,
      },
      select: { id: true, reference: true },
    });
    return { ...created, ...flags };
  });
}
