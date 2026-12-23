import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LineThumb } from "@/components/cart/cart-parts";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ORDER_SUPPORT_PATH } from "@/content/policies";
import { requireAccount } from "@/lib/account/session";
import { normaliseOrderNumber } from "@/lib/complaints/rules";
import { db } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { ORDER_STATUS_TEXT } from "@/lib/order-status";
import { getStoreSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { accountOrder } from "@/services/account";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

const PAYMENT: Record<string, string> = { DEMO_UNPAID: "Demo, nothing to pay", UNPAID: "Not paid yet", PAID: "Paid", REFUNDED: "Refunded" };

function Row({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "border-t border-line pt-3 font-heading text-lg font-semibold")}>
      <dt className={strong ? undefined : "text-text-muted"}>{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

export default async function AccountOrderPage({ params }: PageProps<"/account/orders/[number]">) {
  const account = await requireAccount();
  const { number } = await params;
  // the customer id is part of the search: another person's order number is "not found", like one that does not exist
  const o = await accountOrder(db, account.customerId, normaliseOrderNumber(decodeURIComponent(number)).slice(0, 30), (await getStoreSettings()).demoMode);
  if (!o) notFound();
  return (
    <>
      <PageHeader eyebrow={`Placed on ${formatDate(o.createdAt)}`} title={o.orderNumber} breadcrumbs={[{ label: "Your account", href: "/account" }, { label: o.orderNumber }]}>
        <p className="flex flex-wrap gap-3">
          <Badge variant={o.status === "DELIVERED" ? "success" : "neutral"}>{ORDER_STATUS_TEXT[o.status] ?? o.status}</Badge>
          {o.isDemo && <Badge variant="warning">Demo order</Badge>}
        </p>
      </PageHeader>
      <Section
        aria-label="Order details"
        space="none"
        className="py-10 sm:py-16 lg:py-20"
        containerClassName="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12 xl:gap-20"
      >
        <div className="min-w-0">
          <h2 className="type-h3">Items</h2>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-center gap-4 py-5">
                <LineThumb src={i.imageUrl} sizes="80px" className="size-20" />
                <div className="min-w-0 flex-1">
                  <p className="font-heading font-medium leading-snug">{i.productName}</p>
                  {i.variantTitle && <p className="mt-1 text-sm text-text-muted">{i.variantTitle}</p>}
                  <p className="mt-1 text-sm tabular-nums text-text-muted">
                    {i.quantity} × {formatINR(i.unitPrice)}
                  </p>
                </div>
                <p className="shrink-0 font-heading font-semibold tabular-nums">{formatINR(i.lineTotal)}</p>
              </li>
            ))}
          </ul>
          {o.status !== "CANCELLED" && (
            <div className="mt-8">
              <p className="text-base leading-relaxed text-text-muted">Something damaged, defective, wrong or missing?</p>
              <Button asChild variant="outline-light" size="lg" className="mt-4">
                <Link href={`${ORDER_SUPPORT_PATH}?order=${encodeURIComponent(o.orderNumber)}`}>Report a problem</Link>
              </Button>
            </div>
          )}
        </div>
        <aside aria-label="Summary" className="h-fit space-y-8 rounded-panel border border-line bg-surface p-6 text-[0.9375rem] shadow-card sm:p-7">
          <dl className="space-y-3">
            <Row label="Subtotal">{formatINR(o.subtotal)}</Row>
            <Row label="Shipping">{o.shippingFee === 0 ? "Free" : formatINR(o.shippingFee)}</Row>
            {o.discount > 0 && <Row label="Discount">−{formatINR(o.discount)}</Row>}
            <Row label="Total" strong>
              {formatINR(o.total)}
            </Row>
            <Row label="Payment">{PAYMENT[o.paymentStatus] ?? o.paymentStatus}</Row>
            {o.deliveredAt && <Row label="Delivered">{formatDate(o.deliveredAt)}</Row>}
          </dl>
          <div className="border-t border-line pt-6">
            <h2 className="type-h4">Delivery address</h2>
            <address className="mt-3 not-italic leading-relaxed text-text-muted">
              {o.shipName}
              <br />
              {o.shipLine1}
              {o.shipLine2 && (
                <>
                  <br />
                  {o.shipLine2}
                </>
              )}
              <br />
              {o.shipCity}, {o.shipState} {o.shipPostalCode}
              <br />
              <span className="tabular-nums">{o.shipPhone}</span>
            </address>
          </div>
        </aside>
      </Section>
    </>
  );
}
