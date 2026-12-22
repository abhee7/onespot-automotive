import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { daysAgo, first, pageMeta, pageParam, type SearchParams } from "./util";

const STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;

export async function listOrders(sp: SearchParams) {
  const q = first(sp.q);
  const status = first(sp.status);
  const range = first(sp.range);
  const where: Prisma.OrderWhereInput = {};
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { shipName: { contains: q, mode: "insensitive" } },
      { shipEmail: { contains: q, mode: "insensitive" } },
      { customer: { name: { contains: q, mode: "insensitive" } } },
      { customer: { email: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (status && (STATUSES as readonly string[]).includes(status)) where.status = status as (typeof STATUSES)[number];
  if (range && ["7", "30", "90"].includes(range)) where.createdAt = { gte: daysAgo(Number(range)) };

  const total = await db.order.count({ where });
  const meta = pageMeta(total, pageParam(sp.page));
  const items = await db.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      total: true,
      createdAt: true,
      shipName: true,
      shipEmail: true,
      isDemo: true,
      _count: { select: { items: true } },
    },
  });
  return { items, ...meta };
}

export async function getOrder(id: string) {
  return db.order.findUnique({
    where: { id },
    include: {
      items: { orderBy: { id: "asc" }, include: { product: { select: { id: true, slug: true } } } },
      customer: { select: { id: true, name: true, email: true, phone: true } },
      inventoryLogs: { orderBy: { createdAt: "desc" }, select: { id: true, change: true, reason: true, createdAt: true } },
    },
  });
}

export type OrderHistoryEntry = { id: string; createdAt: Date; summary: string; actorName: string | null };

/** Status and payment changes of one order, oldest first, from the audit log. */
export async function getOrderHistory(orderId: string): Promise<OrderHistoryEntry[]> {
  const rows = await db.auditLog.findMany({
    where: { entity: "Order", entityId: orderId, action: { in: ["ORDER_STATUS", "ORDER_PAYMENT", "ORDER_REFUND"] } },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: { id: true, createdAt: true, summary: true, actorId: true },
  });
  const ids = [...new Set(rows.flatMap((r) => (r.actorId ? [r.actorId] : [])))];
  const users = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  const names = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((r) => ({ id: r.id, createdAt: r.createdAt, summary: r.summary ?? "", actorName: r.actorId ? (names.get(r.actorId) ?? "Removed account") : null }));
}