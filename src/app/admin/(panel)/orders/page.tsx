import type { Metadata } from "next";
import Link from "next/link";
import { Eye } from "lucide-react";
import { EmptyRow, OrderStatusBadge, PageHeader, Pagination, PaymentBadge, Pill, TableCard } from "@/components/admin/common";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { FilterBar } from "@/components/admin/filter-bar";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { formatDateTime, formatINR } from "@/lib/format";
import { listOrders } from "@/services/admin/orders";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requirePermission("orders.view");
  const sp = await searchParams;
  const { items, page, pageCount, total } = await listOrders(sp);
  return (
    <>
      <PageHeader
        title="Orders"
        description="Orders placed through the storefront checkout. The site takes no payment: confirm each order with the customer and arrange payment."
        actions={<AutoRefresh signals={[{ value: total, message: "New order received — {n} new" }]} />}
      />
      <FilterBar
        searchPlaceholder="Order no., customer name or email…"
        filters={[
          {
            name: "status",
            label: "Status",
            options: ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"].map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() })),
          },
          { name: "range", label: "Date", options: [{ value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }] },
        ]}
      />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Items</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="text-right">View</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={8} message="No orders match these filters." />}
            {items.map((o) => (
              <TableRow key={o.id}>
                <TableCell>
                  <Link href={`/admin/orders/${o.id}`} className="font-medium hover:text-brand">
                    {o.orderNumber}
                  </Link>
                  {o.isDemo && (
                    <span className="ml-1.5">
                      <Pill tone="orange">Demo</Pill>
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <p>{o.shipName}</p>
                  <p className="text-xs text-text-muted">{o.shipEmail}</p>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-text-muted">{formatDateTime(o.createdAt)}</TableCell>
                <TableCell className="text-right">{o._count.items}</TableCell>
                <TableCell className="text-right font-heading">{formatINR(o.total)}</TableCell>
                <TableCell>
                  <OrderStatusBadge status={o.status} />
                </TableCell>
                <TableCell>
                  <PaymentBadge status={o.paymentStatus} />
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="icon-sm" aria-label={`View order ${o.orderNumber}`}>
                    <Link href={`/admin/orders/${o.id}`}>
                      <Eye />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination basePath="/admin/orders" params={sp} page={page} pageCount={pageCount} total={total} />
      </TableCard>
    </>
  );
}
