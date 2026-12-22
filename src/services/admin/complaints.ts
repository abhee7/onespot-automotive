import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { COMPLAINT_STATUSES, COMPLAINT_TYPES, OPEN_STATUSES } from "@/lib/complaints/rules";
import { db } from "@/lib/db";
import { first, pageMeta, pageParam, type SearchParams } from "./util";

export async function listComplaints(sp: SearchParams) {
  const q = first(sp.q);
  const status = first(sp.status);
  const type = first(sp.type);
  const review = first(sp.review);
  const where: Prisma.ComplaintWhereInput = {};
  if (q) {
    where.OR = [
      { reference: { contains: q, mode: "insensitive" } },
      { order: { orderNumber: { contains: q, mode: "insensitive" } } },
      { contactName: { contains: q, mode: "insensitive" } },
    ];
  }
  if (status === "OPEN") where.status = { in: [...OPEN_STATUSES] };
  else if (status && (COMPLAINT_STATUSES as readonly string[]).includes(status)) where.status = status as (typeof COMPLAINT_STATUSES)[number];
  if (type && (COMPLAINT_TYPES as readonly string[]).includes(type)) where.type = type as (typeof COMPLAINT_TYPES)[number];
  if (review === "1") where.needsManualReview = true;

  const total = await db.complaint.count({ where });
  const meta = pageMeta(total, pageParam(sp.page));
  const items = await db.complaint.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      reference: true,
      type: true,
      status: true,
      resolution: true,
      contactName: true,
      reportedLate: true,
      needsManualReview: true,
      createdAt: true,
      order: { select: { id: true, orderNumber: true, isDemo: true } },
      _count: { select: { evidence: true } },
    },
  });
  return { items, ...meta };
}

export async function countOpenComplaints(): Promise<number> {
  return db.complaint.count({ where: { status: { in: [...OPEN_STATUSES] } } });
}

export async function getComplaint(id: string) {
  return db.complaint.findUnique({
    where: { id },
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          total: true,
          isDemo: true,
          createdAt: true,
          deliveredAt: true,
          policyAcceptedAt: true,
          policyVersion: true,
          fitmentConfirmedAt: true,
          shipName: true,
          shipPhone: true,
          shipEmail: true,
        },
      },
      evidence: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, format: true, bytes: true, width: true, height: true, durationSec: true, createdAt: true } },
      notes: { orderBy: { createdAt: "asc" }, select: { id: true, body: true, createdAt: true, author: { select: { name: true } } } },
      decidedBy: { select: { name: true } },
    },
  });
}

export async function complaintsForOrder(orderId: string) {
  return db.complaint.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
    select: { id: true, reference: true, type: true, status: true, createdAt: true },
  });
}

export type ComplaintHistoryEntry = { id: string; createdAt: Date; summary: string; actorName: string | null; result: string };

/** Everything recorded about one report, oldest first, from the append-only audit log. */
export async function getComplaintHistory(complaintId: string): Promise<ComplaintHistoryEntry[]> {
  const rows = await db.auditLog.findMany({
    where: { entity: "Complaint", entityId: complaintId, action: { not: "COMPLAINT_EVIDENCE_VIEW" } },
    orderBy: { createdAt: "asc" },
    take: 300,
    select: { id: true, createdAt: true, summary: true, actorId: true, result: true },
  });
  const ids = [...new Set(rows.flatMap((r) => (r.actorId ? [r.actorId] : [])))];
  const users = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  const names = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((r) => ({ id: r.id, createdAt: r.createdAt, summary: r.summary ?? "", result: r.result, actorName: r.actorId ? (names.get(r.actorId) ?? "Removed account") : null }));
}
