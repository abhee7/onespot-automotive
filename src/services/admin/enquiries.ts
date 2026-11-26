import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { first, pageMeta, pageParam, type SearchParams } from "./util";

const TYPES = ["PRODUCT", "CONTACT", "MODIFICATION", "WHATSAPP"] as const;
const STATUSES = ["NEW", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

export async function listEnquiries(sp: SearchParams) {
  const q = first(sp.q);
  const type = first(sp.type);
  const status = first(sp.status);
  const where: Prisma.EnquiryWhereInput = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
      { subject: { contains: q, mode: "insensitive" } },
      { message: { contains: q, mode: "insensitive" } },
    ];
  }
  if (type && (TYPES as readonly string[]).includes(type)) where.type = type as (typeof TYPES)[number];
  if (status && (STATUSES as readonly string[]).includes(status)) where.status = status as (typeof STATUSES)[number];

  const total = await db.enquiry.count({ where });
  const meta = pageMeta(total, pageParam(sp.page));
  const items = await db.enquiry.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: meta.skip,
    take: meta.take,
    include: {
      product: { select: { id: true, name: true, slug: true } },
      customer: { select: { id: true, name: true } },
    },
  });
  return { items, ...meta };
}
