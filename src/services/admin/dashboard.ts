import "server-only";
import { NEW_ENQUIRY_WHERE, UNSOLD_ORDER_STATUSES } from "@/validations/admin";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/settings";
import { daysAgo } from "./util";

const dayKey = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export async function getOverview() {
  // only live (published) products: imported drafts have no Onespot stock yet
  // supplied-to-order listings (lib/supply) are meant to have none, so they are not a warning
  const lowWhere = { status: "PUBLISHED" as const, stock: { lte: db.product.fields.lowStockThreshold }, NOT: { powertronicListing: { isNot: null }, stock: { lte: 0 } } };
  const since = daysAgo(89);
  // once the store takes real orders, demo orders no longer count
  const { demoMode } = await getStoreSettings();
  const counted = demoMode ? {} : { isDemo: false };

  const [
    productCount,
    orderCount,
    customerCount,
    enquiryCount,
    newEnquiryCount,
    revenueAgg,
    lowStockCount,
    recentOrders,
    best,
    recentEnquiries,
    lowStock,
    seriesOrders,
    awaitingReview,
    publishedProducts,
    readyToImport,
    recentActivity,
  ] = await Promise.all([
    db.product.count(),
    db.order.count({ where: counted }),
    db.customer.count(),
    db.enquiry.count(),
    db.enquiry.count({ where: NEW_ENQUIRY_WHERE }),
    db.order.aggregate({ _sum: { total: true }, where: { ...counted, status: { notIn: [...UNSOLD_ORDER_STATUSES] } } }),
    db.product.count({ where: { isActive: true, ...lowWhere } }),
    db.order.findMany({
      where: counted,
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, orderNumber: true, status: true, total: true, createdAt: true, shipName: true },
    }),
    db.orderItem.groupBy({
      by: ["productId"],
      where: { productId: { not: null }, order: { ...counted, status: { notIn: [...UNSOLD_ORDER_STATUSES] } } },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    db.enquiry.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, name: true, type: true, status: true, subject: true, message: true, createdAt: true },
    }),
    db.product.findMany({
      where: { isActive: true, ...lowWhere },
      orderBy: { stock: "asc" },
      take: 6,
      select: { id: true, name: true, sku: true, stock: true, lowStockThreshold: true },
    }),
    db.order.findMany({
      where: { ...counted, createdAt: { gte: since }, status: { notIn: [...UNSOLD_ORDER_STATUSES] } },
      select: { createdAt: true, total: true },
    }),
    db.product.count({ where: { status: { in: ["NEEDS_REVIEW", "DRAFT"] } } }),
    db.product.count({ where: { status: "PUBLISHED" } }),
    db.sourceProduct.count({ where: { status: "READY_TO_IMPORT" } }),
    db.importLog.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, level: true, action: true, message: true, createdAt: true } }),
  ]);

  const productIds = best.map((b) => b.productId).filter((x): x is string => !!x);
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, sku: true, price: true, images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
  });
  const bestSellers = best.flatMap((b) => {
    const p = products.find((x) => x.id === b.productId);
    return p ? [{ id: p.id, name: p.name, sku: p.sku, price: p.price, image: p.images[0]?.url ?? null, sold: b._sum.quantity ?? 0 }] : [];
  });

  // daily series for the last 90 days (IST buckets)
  const buckets = new Map<string, { revenue: number; orders: number }>();
  for (let i = 89; i >= 0; i--) buckets.set(dayKey(daysAgo(i)), { revenue: 0, orders: 0 });
  for (const o of seriesOrders) {
    const b = buckets.get(dayKey(o.createdAt));
    if (b) {
      b.revenue += o.total;
      b.orders += 1;
    }
  }
  const series = [...buckets.entries()].map(([date, v]) => ({ date, ...v }));

  return {
    demoMode,
    counts: {
      products: productCount,
      orders: orderCount,
      customers: customerCount,
      enquiries: enquiryCount,
      newEnquiries: newEnquiryCount,
      revenue: revenueAgg._sum.total ?? 0,
      lowStock: lowStockCount,
      awaitingReview,
      publishedProducts,
      readyToImport,
    },
    recentActivity,
    recentOrders,
    bestSellers,
    recentEnquiries,
    lowStock,
    series,
  };
}

