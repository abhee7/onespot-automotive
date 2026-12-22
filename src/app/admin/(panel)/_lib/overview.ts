import "server-only";
import { NEW_ENQUIRY_WHERE, UNSOLD_ORDER_STATUSES } from "@/validations/admin";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/settings";
import { daysAgo } from "@/services/admin/util";

// The overview, fetched widget by widget: a role only ever loads what it may see (services/admin/dashboard.ts loads all).

const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const skip = Promise.resolve(null);

export async function getOverviewFor(role: string) {
  const may = {
    products: can(role, "products.view"),
    orders: can(role, "orders.view"),
    finance: can(role, "dashboard.finance"),
    customers: can(role, "customers.view"),
    enquiries: can(role, "enquiries.manage"),
    inventory: can(role, "inventory.view"),
    catalogue: can(role, "catalogue.view"),
  };
  const { demoMode } = await getStoreSettings();
  const counted = demoMode ? {} : { isDemo: false };
  // only live products: imported drafts have no Onespot stock yet, and supplied-to-order listings are meant to have none
  const lowWhere = { isActive: true, status: "PUBLISHED" as const, stock: { lte: db.product.fields.lowStockThreshold }, NOT: { powertronicListing: { isNot: null }, stock: { lte: 0 } } };
  const sales = may.orders || may.finance;

  const [products, orders, customers, enquiries, revenue, lowStock, recentOrders, best, recentEnquiries, seriesOrders, catalogue] = await Promise.all([
    may.products
      ? Promise.all([db.product.count(), db.product.count({ where: { status: { in: ["NEEDS_REVIEW", "DRAFT"] } } }), db.product.count({ where: { status: "PUBLISHED" } })]).then(([total, awaitingReview, published]) => ({ total, awaitingReview, published }))
      : skip,
    may.orders ? db.order.count({ where: counted }) : skip,
    may.customers ? db.customer.count() : skip,
    may.enquiries ? Promise.all([db.enquiry.count(), db.enquiry.count({ where: NEW_ENQUIRY_WHERE })]).then(([total, fresh]) => ({ total, fresh })) : skip,
    may.finance ? db.order.aggregate({ _sum: { total: true }, where: { ...counted, status: { notIn: [...UNSOLD_ORDER_STATUSES] } } }).then((a) => a._sum.total ?? 0) : skip,
    may.inventory
      ? Promise.all([
          db.product.count({ where: lowWhere }),
          db.product.findMany({ where: lowWhere, orderBy: { stock: "asc" }, take: 6, select: { id: true, name: true, sku: true, stock: true, lowStockThreshold: true } }),
        ]).then(([count, rows]) => ({ count, rows }))
      : skip,
    may.orders
      ? db.order.findMany({
          where: counted,
          orderBy: { createdAt: "desc" },
          take: 8,
          select: { id: true, orderNumber: true, status: true, createdAt: true, shipName: true, total: may.finance },
        })
      : skip,
    may.products && sales
      ? db.orderItem.groupBy({
          by: ["productId"],
          where: { productId: { not: null }, order: { ...counted, status: { notIn: [...UNSOLD_ORDER_STATUSES] } } },
          _sum: { quantity: true },
          orderBy: { _sum: { quantity: "desc" } },
          take: 5,
        })
      : skip,
    may.enquiries
      ? db.enquiry.findMany({ orderBy: { createdAt: "desc" }, take: 5, select: { id: true, name: true, type: true, status: true, subject: true, message: true, createdAt: true } })
      : skip,
    may.finance ? db.order.findMany({ where: { ...counted, createdAt: { gte: daysAgo(89) }, status: { notIn: [...UNSOLD_ORDER_STATUSES] } }, select: { createdAt: true, total: true } }) : skip,
    may.catalogue
      ? Promise.all([
          db.sourceProduct.count({ where: { status: "READY_TO_IMPORT" } }),
          db.importLog.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, level: true, action: true, message: true, createdAt: true } }),
        ]).then(([readyToImport, activity]) => ({ readyToImport, activity }))
      : skip,
  ]);

  let bestSellers: { id: string; name: string; sku: string; image: string | null; sold: number }[] | null = null;
  if (best) {
    const ids = best.map((b) => b.productId).filter((x): x is string => !!x);
    const rows = await db.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, sku: true, images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } } });
    bestSellers = best.flatMap((b) => {
      const p = rows.find((x) => x.id === b.productId);
      return p ? [{ id: p.id, name: p.name, sku: p.sku, image: p.images[0]?.url ?? null, sold: b._sum.quantity ?? 0 }] : [];
    });
  }

  let series: { date: string; revenue: number; orders: number }[] | null = null;
  if (seriesOrders) {
    const buckets = new Map<string, { revenue: number; orders: number }>();
    for (let i = 89; i >= 0; i--) buckets.set(dayKey(daysAgo(i)), { revenue: 0, orders: 0 });
    for (const o of seriesOrders) {
      const b = buckets.get(dayKey(o.createdAt));
      if (b) {
        b.revenue += o.total;
        b.orders += 1;
      }
    }
    series = [...buckets.entries()].map(([date, v]) => ({ date, ...v }));
  }

  return { may, demoMode, products, orders, customers, enquiries, revenue, lowStock, recentOrders, bestSellers, recentEnquiries, series, catalogue };
}
