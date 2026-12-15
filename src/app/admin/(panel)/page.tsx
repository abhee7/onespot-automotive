import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Boxes, ClipboardCheck, IndianRupee, MessageSquare, Package, PackageSearch, ShoppingCart, Store, Users } from "lucide-react";
import { OrderStatusBadge, PageHeader, Pill, TableCard, Thumb, EnquiryStatusBadge, EnquiryTypeBadge } from "@/components/admin/common";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { SalesChart } from "@/components/admin/sales-chart";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/guards";
import { formatDateTime, formatINR } from "@/lib/format";
import { getOverview } from "@/services/admin/dashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Overview" };

function Kpi({ label, value, sub, icon: Icon, href, tone }: { label: string; value: string | number; sub?: string; icon: typeof Package; href: string; tone?: "warn" }) {
  return (
    // NextKit "top card": tinted icon disc, label, bold figure
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-xl bg-card p-5 shadow-[var(--admin-shadow)] transition-shadow hover:shadow-[0_10px_30px_-12px_rgb(23_80_235_/_0.35)]"
    >
      <span
        className={`flex size-12 shrink-0 items-center justify-center rounded-full ${tone === "warn" ? "bg-warning/15 text-warning" : "bg-brand-soft text-brand"}`}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-text-muted">{label}</span>
        <span className="mt-0.5 block text-2xl font-bold leading-tight text-text">{value}</span>
        {sub && <span className="block truncate text-xs text-text-muted">{sub}</span>}
      </span>
    </Link>
  );
}

function Panel({ title, action, children }: { title: string; action?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <TableCard>
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="font-heading text-sm font-semibold">{title}</h3>
        {action && (
          <Link href={action.href} className="text-xs text-brand hover:underline">
            {action.label}
          </Link>
        )}
      </div>
      {children}
    </TableCard>
  );
}

export default async function OverviewPage({ searchParams }: PageProps<"/admin">) {
  await requireUser();
  const sp = await searchParams;
  const data = await getOverview();
  const c = data.counts;

  return (
    <div className="space-y-5">
      {sp.denied && (
        <p role="alert" className="flex items-center gap-2 rounded-sm border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
          <AlertTriangle className="size-4" /> You do not have permission to open that page. Settings are available to Admin users only.
        </p>
      )}
      <PageHeader
        title="Overview"
        description="A live snapshot of the store."
        actions={
          <AutoRefresh
            signals={[
              { value: c.orders, message: "New order received — {n} new" },
              { value: c.enquiries, message: "New enquiry received — {n} new" },
            ]}
          />
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Kpi label="Products" value={c.products} icon={Package} href="/admin/products" />
        <Kpi label="Orders" value={c.orders} icon={ShoppingCart} href="/admin/orders" />
        <Kpi label="Customers" value={c.customers} icon={Users} href="/admin/customers" />
        <Kpi label="Enquiries" value={c.enquiries} sub={`${c.newEnquiries} new`} icon={MessageSquare} href="/admin/enquiries" />
        <Kpi label={data.demoMode ? "Demo revenue" : "Order value"} value={formatINR(c.revenue)} sub={data.demoMode ? "Non-cancelled orders" : "Real orders, paid or not, without cancelled"} icon={IndianRupee} href="/admin/orders" />
        <Kpi label="Low stock" value={c.lowStock} sub="At or below threshold" icon={Boxes} href="/admin/inventory?low=1" tone={c.lowStock > 0 ? "warn" : undefined} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Awaiting review" value={c.awaitingReview} sub="Draft + needs review" icon={ClipboardCheck} href="/admin/products?status=NEEDS_REVIEW" tone={c.awaitingReview > 0 ? "warn" : undefined} />
        <Kpi label="Published products" value={c.publishedProducts} sub="Live on the storefront" icon={Store} href="/admin/products?status=PUBLISHED" />
        <Kpi label="Ready to import" value={c.readyToImport} sub="Staged, passed checks" icon={PackageSearch} href="/admin/catalogue?tab=READY_TO_IMPORT" />
      </div>

      <Panel title="Sales · last 30 / 90 days">
        <div className="p-4">
          <SalesChart series={data.series} />
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Recent orders" action={{ href: "/admin/orders", label: "View all" }}>
          <ul className="divide-y divide-border">
            {data.recentOrders.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No orders yet.</li>}
            {data.recentOrders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-2/60">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{o.orderNumber}</p>
                    <p className="truncate text-xs text-text-muted">
                      {o.shipName} · {formatDateTime(o.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <OrderStatusBadge status={o.status} />
                    <span className="w-20 text-right font-heading text-sm">{formatINR(o.total)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Best-selling products" action={{ href: "/admin/products", label: "All products" }}>
          <ul className="divide-y divide-border">
            {data.bestSellers.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No sales yet.</li>}
            {data.bestSellers.map((p, i) => (
              <li key={p.id}>
                <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2/60">
                  <span className="w-4 font-heading text-xs text-text-muted">{i + 1}</span>
                  <Thumb src={p.image} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-text-muted">{p.sku}</p>
                  </div>
                  <Pill tone="orange">{p.sold} sold</Pill>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Recent enquiries" action={{ href: "/admin/enquiries", label: "View all" }}>
          <ul className="divide-y divide-border">
            {data.recentEnquiries.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No enquiries yet.</li>}
            {data.recentEnquiries.map((e) => (
              <li key={e.id}>
                <Link href={`/admin/enquiries?q=${encodeURIComponent(e.name)}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-2/60">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{e.subject || e.message}</p>
                    <p className="truncate text-xs text-text-muted">
                      {e.name} · {formatDateTime(e.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <EnquiryTypeBadge type={e.type} />
                    <EnquiryStatusBadge status={e.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Recent catalogue activity" action={{ href: "/admin/catalogue?view=log", label: "Open log" }}>
          <ul className="divide-y divide-border">
            {data.recentActivity.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No import activity yet.</li>}
            {data.recentActivity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{a.message}</p>
                  <p className="text-xs text-text-muted">
                    {a.action} · {formatDateTime(a.createdAt)}
                  </p>
                </div>
                <Pill tone={a.level === "ERROR" ? "red" : a.level === "WARN" ? "amber" : "gray"}>{a.level}</Pill>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Low-stock products" action={{ href: "/admin/inventory?low=1", label: "Open inventory" }}>
          <ul className="divide-y divide-border">
            {data.lowStock.length === 0 && <li className="p-6 text-center text-sm text-text-muted">All products are well stocked.</li>}
            {data.lowStock.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-text-muted">
                    {p.sku} · threshold {p.lowStockThreshold}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={p.stock <= 0 ? "red" : "amber"}>{p.stock <= 0 ? "Out of stock" : `${p.stock} left`}</Pill>
                  <Button asChild size="xs" variant="outline">
                    <Link href={`/admin/inventory?q=${encodeURIComponent(p.sku)}`}>Restock</Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}


