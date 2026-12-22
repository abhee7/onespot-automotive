import "server-only";
import { UNSOLD_ORDER_STATUSES } from "@/validations/admin";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/settings";
import { first, pageMeta, pageParam, type SearchParams } from "./util";

export async function listCustomers(sp: SearchParams) {
  const q = first(sp.q);
  const where: Prisma.CustomerWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
        ],
      }
    : {};
  const total = await db.customer.count({ where });
  const meta = pageMeta(total, pageParam(sp.page));
  const rows = await db.customer.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: meta.skip,
    take: meta.take,
    select: { id: true, name: true, email: true, phone: true, createdAt: true, isSample: true },
  });
  const ids = rows.map((r) => r.id);
  const { demoMode } = await getStoreSettings();
  const agg = await db.order.groupBy({
    by: ["customerId"],
    where: { customerId: { in: ids }, status: { notIn: [...UNSOLD_ORDER_STATUSES] }, ...(demoMode ? {} : { isDemo: false }) },
    _sum: { total: true },
    _count: { _all: true },
  });
  const items = rows.map((r) => {
    const a = agg.find((x) => x.customerId === r.id);
    return { ...r, orders: a?._count._all ?? 0, spent: a?._sum.total ?? 0 };
  });
  return { items, ...meta };
}

export async function getCustomer(id: string) {
  return db.customer.findUnique({
    where: { id },
    include: {
      addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      orders: {
        orderBy: { createdAt: "desc" },
        select: { id: true, orderNumber: true, status: true, total: true, createdAt: true },
      },
      enquiries: {
        orderBy: { createdAt: "desc" },
        select: { id: true, type: true, status: true, subject: true, message: true, createdAt: true },
      },
    },
  });
}
