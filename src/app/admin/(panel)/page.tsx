import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Boxes, ClipboardCheck, IndianRupee, MessageSquare, Package, PackageSearch, ShoppingCart, Store, Users } from "lucide-react";
import { OrderStatusBadge, PageHeader, Pill, TableCard, Thumb, EnquiryStatusBadge, EnquiryTypeBadge } from "@/components/admin/common";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { SalesChart } from "@/components/admin/sales-chart";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/guards";
import { formatDateTime, formatINR } from "@/lib/format";
import { getOverviewFor } from "./_lib/overview";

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
  const user = await requirePermission("dashboard.view");
  const sp = await searchParams;
  const d = await getOverviewFor(user.role);
  const signals = [
    ...(d.orders !== null ? [{ value: d.orders, message: "New order received — {n} new" }] : []),
    ...(d.enquiries ? [{ value: d.enquiries.total, message: "New enquiry received — {n} new" }] : []),
  ];

  return (
    <div className="space-y-5">
      {sp.denied && (
        <p role="alert" className="flex items-center gap-2 rounded-sm border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
          <AlertTriangle className="size-4 shrink-0" /> Your role cannot open that page or make that change. Ask a Super Admin if you need it.
        </p>
      )}
      <PageHeader title="Overview" description="A live snapshot of the store." actions={signals.length > 0 ? <AutoRefresh signals={signals} /> : undefined} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {d.products && <Kpi label="Products" value={d.products.total} icon={Package} href="/admin/products" />}
        {d.orders !== null && <Kpi label="Orders" value={d.orders} icon={ShoppingCart} href="/admin/orders" />}
        {d.customers !== null && <Kpi label="Customers" value={d.customers} icon={Users} href="/admin/customers" />}
        {d.enquiries && <Kpi label="Enquiries" value={d.enquiries.total} sub={`${d.enquiries.fresh} new`} icon={MessageSquare} href="/admin/enquiries" />}
        {d.revenue !== null && (
          <Kpi
            label={d.demoMode ? "Demo revenue" : "Order value"}
            value={formatINR(d.revenue)}
            sub={d.demoMode ? "Non-cancelled orders" : "Real orders, paid or not, without cancelled"}
            icon={IndianRupee}
            href={d.may.orders ? "/admin/orders" : "/admin"}
          />
        )}
        {d.lowStock && <Kpi label="Low stock" value={d.lowStock.count} sub="At or below threshold" icon={Boxes} href="/admin/inventory?low=1" tone={d.lowStock.count > 0 ? "warn" : undefined} />}
      </div>

      {(d.products || d.catalogue) && (
        <div className="grid gap-3 sm:grid-cols-3">
          {d.products && (
            <>
              <Kpi label="Awaiting review" value={d.products.awaitingReview} sub="Draft + needs review" icon={ClipboardCheck} href="/admin/products?status=NEEDS_REVIEW" tone={d.products.awaitingReview > 0 ? "warn" : undefined} />
              <Kpi label="Published products" value={d.products.published} sub="Live on the storefront" icon={Store} href="/admin/products?status=PUBLISHED" />
            </>
          )}
          {d.catalogue && <Kpi label="Ready to import" value={d.catalogue.readyToImport} sub="Staged, passed checks" icon={PackageSearch} href="/admin/catalogue?tab=READY_TO_IMPORT" />}
        </div>
      )}

      {d.series && (
        <Panel title="Sales · last 30 / 90 days">
          <div className="p-4">
            <SalesChart series={d.series} />
          </div>
        </Panel>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {d.recentOrders && (
          <Panel title="Recent orders" action={{ href: "/admin/orders", label: "View all" }}>
            <ul className="divide-y divide-border">
              {d.recentOrders.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No orders yet.</li>}
              {d.recentOrders.map((o) => (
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
                      {d.may.finance && <span className="w-20 text-right font-heading text-sm">{formatINR(o.total)}</span>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {d.bestSellers && (
          <Panel title="Best-selling products" action={{ href: "/admin/products", label: "All products" }}>
            <ul className="divide-y divide-border">
              {d.bestSellers.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No sales yet.</li>}
              {d.bestSellers.map((p, i) => (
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
        )}

        {d.recentEnquiries && (
          <Panel title="Recent enquiries" action={{ href: "/admin/enquiries", label: "View all" }}>
            <ul className="divide-y divide-border">
              {d.recentEnquiries.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No enquiries yet.</li>}
              {d.recentEnquiries.map((e) => (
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
        )}

        {d.catalogue && (
          <Panel title="Recent catalogue activity" action={{ href: "/admin/catalogue?view=log", label: "Open log" }}>
            <ul className="divide-y divide-border">
              {d.catalogue.activity.length === 0 && <li className="p-6 text-center text-sm text-text-muted">No import activity yet.</li>}
              {d.catalogue.activity.map((a) => (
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
        )}

        {d.lowStock && (
          <Panel title="Low-stock products" action={{ href: "/admin/inventory?low=1", label: "Open inventory" }}>
            <ul className="divide-y divide-border">
              {d.lowStock.rows.length === 0 && <li className="p-6 text-center text-sm text-text-muted">All products are well stocked.</li>}
              {d.lowStock.rows.map((p) => (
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
        )}
      </div>
    </div>
  );
}
