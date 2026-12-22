import type { Metadata } from "next";
import Link from "next/link";
import { AdjustStockButton } from "@/components/admin/adjust-stock";
import { ActiveBadge, EmptyRow, PageHeader, Pill, StockBadge, TableCard, Thumb } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listInventory, listInventoryLogs } from "@/services/admin/inventory";
import { first, type SearchParams } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inventory" };

// Pinned to the right edge so "Adjust stock" stays reachable when the table scrolls sideways on narrow screens.
const STICKY_ACTIONS = "sticky right-0 z-10 bg-card text-right shadow-[-8px_0_8px_-8px_rgb(0_0_0/0.15)]";

const REASON_TONE ={ INITIAL: "gray", RESTOCK: "green", SALE: "blue", ADJUSTMENT: "amber", RETURN: "violet", CANCELLATION: "orange" } as const;

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  const user = await requirePermission("inventory.view");
  const canAdjust = can(user.role, "inventory.edit");
  const canOrders = can(user.role, "orders.view");
  const sp = await searchParams;
  const tab = first(sp.tab) === "log" ? "log" : "stock";
  const low = first(sp.low) === "1";
  const q = first(sp.q);

  const tabLink = (t: string, label: string) => (
    <Link
      href={t === "log" ? "/admin/inventory?tab=log" : "/admin/inventory"}
      className={cn("border-b-2 px-3 py-2 text-sm font-medium", tab === t ? "border-brand text-foreground" : "border-transparent text-text-muted hover:text-foreground")}
    >
      {label}
    </Link>
  );

  const lowHref = (() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (!low) p.set("low", "1");
    const s = p.toString();
    return s ? `/admin/inventory?${s}` : "/admin/inventory";
  })();

  return (
    <>
      <PageHeader title="Inventory" description="Stock levels and every change made to them." />
      <div className="mb-4 flex gap-1 border-b border-border" role="navigation" aria-label="Inventory views">
        {tabLink("stock", "Stock levels")}
        {tabLink("log", "Inventory log")}
      </div>

      {tab === "stock" ? <StockTab q={q} low={low} lowHref={lowHref} sp={sp} canAdjust={canAdjust} /> : <LogTab canOrders={canOrders} />}
    </>
  );
}

async function StockTab({ low, lowHref, sp, canAdjust }: { q?: string; low: boolean; lowHref: string; sp: SearchParams; canAdjust: boolean }) {
  const items = await listInventory(sp);
  return (
    <>
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1">
          <FilterBar searchPlaceholder="Search name or SKU…" />
        </div>
        <Button asChild variant={low ? "default" : "outline"} size="sm" className="mt-0">
          <Link href={lowHref} aria-pressed={low}>
            Low stock only
          </Link>
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14" />
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Stock</TableHead>
              <TableHead className="text-right">Threshold</TableHead>
              <TableHead>State</TableHead>
              <TableHead className={STICKY_ACTIONS}>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={6} message={low ? "No low-stock products. Everything is healthy." : "No products found."} />}
            {items.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <Thumb src={p.image} />
                </TableCell>
                <TableCell className="min-w-36 whitespace-normal sm:min-w-48">
                  <Link href={`/admin/products/${p.id}`} className="font-medium hover:text-brand">
                    {p.name}
                  </Link>
                  <p className="text-xs text-text-muted">
                    {p.sku} {!p.isActive && <ActiveBadge active={false} />}
                  </p>
                  {/* The Stock column scrolls out of view on phones, so repeat the count here. */}
                  <p className="text-xs font-medium sm:hidden">{p.stock} in stock</p>
                  {p.variants.length > 1 && (
                    <p className="text-xs text-text-muted">
                      {p.variants.length} variants: {p.variants.map((v) => `${v.title} ${v.stock}`).join(" · ")}
                    </p>
                  )}
                </TableCell>
                <TableCell className="text-right font-heading text-base">{p.stock}</TableCell>
                <TableCell className="text-right text-text-muted">{p.lowStockThreshold}</TableCell>
                <TableCell>
                  <StockBadge stock={p.stock} threshold={p.lowStockThreshold} />
                </TableCell>
                <TableCell className={STICKY_ACTIONS}>
                  {canAdjust ? <AdjustStockButton product={{ id: p.id, name: p.name, sku: p.sku, stock: p.stock, variants: p.variants }} /> : <span className="text-xs text-text-muted">View only</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </>
  );
}

async function LogTab({ canOrders }: { canOrders: boolean }) {
  const logs = await listInventoryLogs();
  return (
    <TableCard>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Product</TableHead>
            <TableHead className="text-right">Change</TableHead>
            <TableHead className="text-right">Stock</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>User</TableHead>
            <TableHead>Order</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.length === 0 && <EmptyRow colSpan={7} message="No inventory movements yet." />}
          {logs.map((l) => (
            <TableRow key={l.id}>
              <TableCell className="whitespace-nowrap text-xs text-text-muted">{formatDateTime(l.createdAt)}</TableCell>
              <TableCell>
                <Link href={`/admin/products/${l.product.id}`} className="font-medium hover:text-brand">
                  {l.product.name}
                </Link>
                {l.note && <p className="max-w-64 truncate text-xs text-text-muted">{l.note}</p>}
              </TableCell>
              <TableCell className={cn("text-right font-heading", l.change > 0 ? "text-success" : l.change < 0 ? "text-danger" : "")}>{l.change > 0 ? `+${l.change}` : l.change}</TableCell>
              <TableCell className="whitespace-nowrap text-right text-text-muted">
                {l.previousStock} → {l.newStock}
              </TableCell>
              <TableCell>
                <Pill tone={REASON_TONE[l.reason]}>{l.reason.charAt(0) + l.reason.slice(1).toLowerCase()}</Pill>
              </TableCell>
              <TableCell className="text-text-muted">{l.userName ?? "System"}</TableCell>
              <TableCell>
                {l.order ? (
                  canOrders ? (
                    <Link href={`/admin/orders/${l.order.id}`} className="text-brand hover:underline">
                      {l.order.orderNumber}
                    </Link>
                  ) : (
                    <span>{l.order.orderNumber}</span>
                  )
                ) : (
                  <span className="text-text-muted">—</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="border-t border-border px-4 py-2 text-xs text-text-muted">Showing the latest 100 movements.</p>
    </TableCard>
  );
}
