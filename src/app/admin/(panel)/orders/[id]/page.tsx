import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OrderStatusBadge, PageHeader, PaymentBadge, Pill, TableCard, Thumb } from "@/components/admin/common";
import { OrderStatusForm } from "@/components/admin/order-status-form";
import { PaymentStatusForm } from "@/components/admin/payment-status-form";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { formatDateTime, formatINR } from "@/lib/format";
import { ComplaintStatusBadge, ComplaintTypeBadge } from "@/components/admin/complaint-badges";
import { complaintsForOrder } from "@/services/admin/complaints";
import { getOrder, getOrderHistory } from "@/services/admin/orders";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Order" };

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <TableCard>
      <div className="border-b border-border px-4 py-3">
        <h3 className="font-heading text-sm font-semibold">{title}</h3>
      </div>
      <div className="p-4 text-sm">{children}</div>
    </TableCard>
  );
}

export default async function OrderDetailPage({ params }: PageProps<"/admin/orders/[id]">) {
  const user = await requirePermission("orders.view");
  const { id } = await params;
  const complaintsView = can(user.role, "complaints.view");
  const [order, history, complaints] = await Promise.all([getOrder(id), getOrderHistory(id), complaintsView ? complaintsForOrder(id) : Promise.resolve([])]);
  if (!order) notFound();
  const may = {
    status: can(user.role, "orders.update"),
    payment: can(user.role, "payments.record"),
    refund: can(user.role, "payments.refund"),
    customer: can(user.role, "customers.view"),
    product: can(user.role, "products.view"),
  };

  return (
    <>
      <PageHeader
        title={`Order ${order.orderNumber}`}
        description={`Placed ${formatDateTime(order.createdAt)}`}
        actions={
          <>
            {order.isDemo && <Pill tone="orange">Demo order</Pill>}
            <OrderStatusBadge status={order.status} />
            <PaymentBadge status={order.paymentStatus} />
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/orders">
                <ArrowLeft /> Orders
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card title={`Items (${order.items.length})`}>
            <ul className="divide-y divide-border">
              {order.items.map((it) => (
                <li key={it.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Thumb src={it.imageUrl} className="size-14" />
                  <div className="min-w-0 flex-1">
                    {it.product && may.product ? (
                      <Link href={`/admin/products/${it.product.id}`} className="block truncate font-medium hover:text-brand">
                        {it.productName}
                      </Link>
                    ) : (
                      <span className="block truncate font-medium">{it.productName}</span>
                    )}
                    <p className="text-xs text-text-muted">
                      {it.productSku} · {formatINR(it.unitPrice)} × {it.quantity}
                    </p>
                    {it.suppliedToOrder && <p className="mt-1 text-xs text-brand">Supplied to order: not taken from stock, order it from the supplier.</p>}
                  </div>
                  <span className="font-heading">{formatINR(it.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-border pt-3">
              <Row label="Subtotal" value={formatINR(order.subtotal)} />
              <Row label="Shipping" value={order.shippingFee === 0 ? "Free" : formatINR(order.shippingFee)} />
              {order.discount > 0 && <Row label="Discount" value={`−${formatINR(order.discount)}`} />}
              <div className="flex justify-between border-t border-border pt-2 font-heading text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(order.total)}</dd>
              </div>
            </dl>
          </Card>
          {order.notes && (
            <Card title="Customer notes">
              <p className="whitespace-pre-wrap text-text-muted">{order.notes}</p>
            </Card>
          )}
          <Card title="History">
            {history.length === 0 ? (
              <p className="text-text-muted">No changes recorded yet.</p>
            ) : (
              <ol className="space-y-2">
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                    <span>{h.summary}</span>
                    <span className="text-xs text-text-muted">
                      {h.actorName ?? "System or customer"} · {formatDateTime(h.createdAt)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          {order.inventoryLogs.length > 0 && (
            <Card title="Inventory movements for this order">
              <ul className="space-y-1 text-xs text-text-muted">
                {order.inventoryLogs.map((l) => (
                  <li key={l.id}>
                    {formatDateTime(l.createdAt)} · {l.reason.toLowerCase()} · {l.change > 0 ? `+${l.change}` : l.change}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <div className="space-y-5">
          {may.status && (
            <Card title="Update status">
              <OrderStatusForm orderId={order.id} current={order.status} />
            </Card>
          )}
          {complaintsView && (
            <Card title={`Problem reports (${complaints.length})`}>
              {complaints.length === 0 ? (
                <p className="text-text-muted">No problem reports for this order.</p>
              ) : (
                <ul className="space-y-2">
                  {complaints.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/admin/complaints/${c.id}`} className="font-medium text-brand hover:underline">
                        {c.reference}
                      </Link>
                      <span className="flex gap-1.5">
                        <ComplaintTypeBadge type={c.type} />
                        <ComplaintStatusBadge status={c.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-text-muted">
                Delivered: {order.deliveredAt ? formatDateTime(order.deliveredAt) : "not recorded"} · Policy accepted:{" "}
                {order.policyAcceptedAt ? formatDateTime(order.policyAcceptedAt) : "not recorded"}
              </p>
            </Card>
          )}
          <Card title="Customer">            {may.customer ? (
              <Link href={`/admin/customers/${order.customer.id}`} className="font-medium text-brand hover:underline">
                {order.customer.name}
              </Link>
            ) : (
              <p className="font-medium">{order.customer.name}</p>
            )}
            <p className="text-text-muted">{order.customer.email}</p>
            {order.customer.phone && <p className="text-text-muted">{order.customer.phone}</p>}
          </Card>
          <Card title="Shipping address">
            <address className="space-y-0.5 not-italic text-text-muted">
              <p className="text-foreground">{order.shipName}</p>
              <p>{order.shipLine1}</p>
              {order.shipLine2 && <p>{order.shipLine2}</p>}
              <p>
                {order.shipCity}, {order.shipState} {order.shipPostalCode}
              </p>
              <p>{order.shipCountry}</p>
              <p className="pt-1">{order.shipPhone}</p>
              <p>{order.shipEmail}</p>
            </address>
          </Card>
          <Card title="Payment">
            <div className="space-y-1.5">
              {order.isDemo ? (
                <>
                  <PaymentBadge status={order.paymentStatus} />
                  <p className="text-xs text-text-muted">Demo order: no payment was taken and nothing is owed.</p>
                </>
              ) : (
                <>
                  {may.payment ? (
                    <PaymentStatusForm orderId={order.id} orderNumber={order.orderNumber} total={formatINR(order.total)} current={order.paymentStatus} canRefund={may.refund} />
                  ) : (
                    <PaymentBadge status={order.paymentStatus} />
                  )}
                  <p className="text-xs text-text-muted">The site takes no payment. Confirm the order with the customer, arrange payment, then record it here.</p>
                </>
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-text-muted">
      <dt>{label}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}
