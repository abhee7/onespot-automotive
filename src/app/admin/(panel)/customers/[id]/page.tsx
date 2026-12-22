import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EnquiryStatusBadge, EnquiryTypeBadge, OrderStatusBadge, PageHeader, Pill, TableCard } from "@/components/admin/common";
import { EditCustomerButton } from "@/components/admin/edit-customer";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { getCustomer } from "@/services/admin/customers";
import { UNSOLD_ORDER_STATUSES } from "@/validations/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customer" };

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

export default async function CustomerDetailPage({ params }: PageProps<"/admin/customers/[id]">) {
  const user = await requirePermission("customers.view");
  const { id } = await params;
  const c = await getCustomer(id);
  if (!c) notFound();
  const spent = c.orders.filter((o) => !(UNSOLD_ORDER_STATUSES as readonly string[]).includes(o.status)).reduce((s, o) => s + o.total, 0);

  return (
    <>
      <PageHeader
        title={c.name}
        description={`Customer since ${formatDate(c.createdAt)}`}
        actions={
          <>
            {c.isSample && <Pill tone="gray">Sample customer</Pill>}
            {can(user.role, "customers.edit") && <EditCustomerButton id={c.id} initial={{ name: c.name, phone: c.phone ?? "", notes: c.notes ?? "" }} />}
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/customers">
                <ArrowLeft /> Customers
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
        <div className="space-y-5">
          <Card title="Contact details">
            <dl className="space-y-1.5">
              <div>
                <dt className="text-xs text-text-muted">Email</dt>
                <dd>{c.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Phone</dt>
                <dd>{c.phone || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Orders / spent</dt>
                <dd>
                  {c.orders.length} orders · <span className="font-heading">{formatINR(spent)}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Internal notes</dt>
                <dd className="whitespace-pre-wrap text-text-muted">{c.notes || "—"}</dd>
              </div>
            </dl>
          </Card>
          <Card title={`Addresses (${c.addresses.length})`}>
            {c.addresses.length === 0 ? (
              <p className="text-text-muted">No saved addresses.</p>
            ) : (
              <ul className="space-y-3">
                {c.addresses.map((a) => (
                  <li key={a.id}>
                    <p className="font-medium">
                      {a.label || "Address"} {a.isDefault && <Pill tone="green">Default</Pill>}
                    </p>
                    <address className="not-italic text-text-muted">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.postalCode}, {a.country}
                    </address>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-5">
          <Card title={`Order history (${c.orders.length})`}>
            {c.orders.length === 0 ? (
              <p className="text-text-muted">No orders yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {c.orders.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 py-2 hover:text-brand">
                      <span>
                        <span className="font-medium">{o.orderNumber}</span>
                        <span className="ml-2 text-xs text-text-muted">{formatDateTime(o.createdAt)}</span>
                      </span>
                      <span className="flex items-center gap-3">
                        <OrderStatusBadge status={o.status} />
                        <span className="w-20 text-right font-heading">{formatINR(o.total)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={`Enquiries (${c.enquiries.length})`}>
            {c.enquiries.length === 0 ? (
              <p className="text-text-muted">No enquiries.</p>
            ) : (
              <ul className="divide-y divide-border">
                {c.enquiries.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{e.subject || e.message}</p>
                      <p className="text-xs text-text-muted">{formatDateTime(e.createdAt)}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <EnquiryTypeBadge type={e.type} />
                      <EnquiryStatusBadge status={e.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
