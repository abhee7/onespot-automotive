import "server-only";
import { db } from "@/lib/db";
import { isSuppliedToOrder } from "@/lib/supply";
import { first, type SearchParams } from "./util";

export async function listInventory(sp: SearchParams) {
  const q = first(sp.q);
  const lowOnly = first(sp.low) === "1";
  const rows = await db.product.findMany({
    where: q
      ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] }
      : undefined,
    // Alphabetical so a row stays where it is after its stock is adjusted ("Low stock only" covers triage).
    orderBy: [{ name: "asc" }, { sku: "asc" }],
    select: {
      id: true,
      name: true,
      sku: true,
      stock: true,
      lowStockThreshold: true,
      isActive: true,
      powertronicListing: { select: { id: true } },
      images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      variants: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, stock: true, isActive: true } },
    },
  });
  const items = rows
    // "Low stock only" leaves out listings that are supplied to order: they are meant to have none
    .filter((r) => !lowOnly || (r.stock <= r.lowStockThreshold && !isSuppliedToOrder(r, r.stock)))
    .map((r) => ({
      id: r.id,
      name: r.name,
      sku: r.sku,
      // for variant products this is the total of the active variants (kept in sync by services/stock)
      stock: r.stock,
      lowStockThreshold: r.lowStockThreshold,
      isActive: r.isActive,
      image: r.images[0]?.url ?? null,
      variants: r.variants,
    }));
  return items;
}

export async function listInventoryLogs() {
  const logs = await db.inventoryLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      product: { select: { id: true, name: true, sku: true } },
      user: { select: { name: true } },
      order: { select: { id: true, orderNumber: true } },
    },
  });
  return logs.map((l) => ({
    id: l.id,
    change: l.change,
    previousStock: l.previousStock,
    newStock: l.newStock,
    reason: l.reason,
    note: l.note,
    createdAt: l.createdAt,
    product: l.product,
    userName: l.user?.name ?? null,
    order: l.order,
  }));
}
