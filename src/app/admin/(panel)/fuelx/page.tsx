import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CircleAlert, Copy, EyeOff, Globe, Images, IndianRupee, PackageSearch, Plus, Tag } from "lucide-react";
import { PageHeader, Pagination, TableCard } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { FuelxTable, type FuelxRow } from "@/components/admin/fuelx/fuelx-table";
import { IMAGE_STATE_LABEL, TabLinks } from "@/components/admin/fuelx/ui";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { EVIDENCE_KINDS, EVIDENCE_LABEL } from "@/lib/ecu/evidence";
import { FUELX, LINES } from "@/lib/ecu/families";
import { FITMENT_STATUSES, FITMENT_STATUS_LABEL } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { getFuelxCounts, imageState, listFuelx, listFuelxManufacturers } from "@/services/admin/fuelx";
import { first, pageParam } from "@/services/admin/util";
import { parseFuelxFilters } from "@/validations/fuelx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FuelX compatibility" };

function Kpi({ label, value, sub, href, icon: Icon, tone }: { label: string; value: number; sub?: string; href: string; icon: typeof Globe; tone?: "warn" | "ok" }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl bg-card p-4 shadow-[var(--admin-shadow)] transition-shadow hover:shadow-[0_10px_30px_-12px_rgb(23_80_235_/_0.35)]">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", tone === "warn" ? "bg-warning/15 text-warning" : tone === "ok" ? "bg-success/15 text-success" : "bg-brand-soft text-brand")}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-text-muted">{label}</span>
        <span className="block text-xl font-bold leading-tight">{value}</span>
        {sub && <span className="block truncate text-[11px] text-text-muted">{sub}</span>}
      </span>
    </Link>
  );
}

const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));

export default async function FuelxListPage({ searchParams }: PageProps<"/admin/fuelx">) {
  const user = await requirePermission("catalogue.view");
  const sp = await searchParams;
  const filters = parseFuelxFilters((k) => first(sp[k]));
  const [list, k, manufacturers] = await Promise.all([listFuelx(db, filters, pageParam(sp.page)), getFuelxCounts(db), listFuelxManufacturers(db)]);

  const rows: FuelxRow[] = list.items.map((f) => ({
    id: f.id,
    ref: f.ref,
    line: f.productLine,
    manufacturer: f.manufacturer.name,
    modelName: f.modelName,
    variant: f.variant,
    yearLabel: f.yearLabel,
    officialPrice: f.officialMrp,
    status: f.status,
    evidence: [...new Set(f.evidence.map((e) => e.kind))],
    image: imageState(f.listingProduct?.images),
    listing: f.listingProduct ? { id: f.listingProduct.id, sku: f.listingProduct.sku, status: f.listingProduct.status, price: f.listingProduct.price, priceApproved: f.listingProduct.priceApproved } : null,
    duplicate: list.duplicateIds.has(f.id),
    isActive: f.isActive,
  }));

  /** the other filters stay when the product tab changes */
  const tabHref = (line?: string) => {
    const p = new URLSearchParams(Object.entries({ ...filters, line }).filter((e): e is [string, string] => !!e[1]));
    return `/admin/fuelx${p.size ? `?${p}` : ""}`;
  };
  const key = JSON.stringify(filters);

  return (
    <div className="space-y-5">
      <PageHeader
        title="FuelX compatibility"
        description="Race Dynamics FuelX Lite, Pro and Pro+ by motorcycle. Each product has its own record and its own evidence: a motorcycle listed for one is not assumed to fit another, or PowerTRONIC."
        actions={
          <>
            <Button asChild variant="brand" size="sm">
              <Link href="/admin/fuelx/new">
                <Plus /> Add FuelX record
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/catalogue?source=race-dynamics">
                <PackageSearch /> Catalogue import
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Officially verified" value={k.verified} sub={`of ${k.total} records`} href="/admin/fuelx?status=OFFICIALLY_VERIFIED" icon={BadgeCheck} tone="ok" />
        <Kpi label="Needs verification" value={k.toVerify} sub="Incl. source document" href="/admin/fuelx?status=NEEDS_VERIFICATION" icon={CircleAlert} tone={k.toVerify ? "warn" : undefined} />
        <Kpi label="No Onespot price" value={k.noPrice} href="/admin/fuelx?price=none" icon={Tag} tone={k.noPrice ? "warn" : undefined} />
        <Kpi label="Prices awaiting approval" value={k.toApprove} href="/admin/fuelx?price=unapproved" icon={IndianRupee} tone={k.toApprove ? "warn" : undefined} />
        <Kpi label="Photo permission pending" value={k.photosWaiting} href="/admin/fuelx?img=pending" icon={Images} tone={k.photosWaiting ? "warn" : undefined} />
        <Kpi label="Possible duplicate pairs" value={list.openPairs} href="/admin/fuelx/duplicates" icon={Copy} tone={list.openPairs ? "warn" : undefined} />
        <Kpi label="Hidden" value={k.hidden} sub="Not shown to customers" href="/admin/fuelx?active=no" icon={EyeOff} />
        <Kpi label="Published listings" value={k.published} href="/admin/fuelx?listing=published" icon={Globe} tone="ok" />
      </div>

      <div>
        <TabLinks
          label="FuelX product"
          tabs={[
            { href: tabHref(), label: "All", active: !filters.line, count: k.total },
            ...FUELX.lines.map((l) => ({ href: tabHref(LINES[l].key), label: LINES[l].name, active: filters.line === LINES[l].key, count: k.lines[l] })),
          ]}
        />
        <FilterBar
          searchPlaceholder="Search model, configuration, ref, SKU…"
          filters={[
            { name: "mfr", label: "Manufacturer", options: manufacturers.map((m) => ({ value: m.id, label: m.name })) },
            { name: "status", label: "Status", options: FITMENT_STATUSES.map((s) => ({ value: s, label: FITMENT_STATUS_LABEL[s] })) },
            { name: "ev", label: "Evidence", options: [...EVIDENCE_KINDS.map((e) => ({ value: e, label: EVIDENCE_LABEL[e] })), { value: "none", label: "No evidence" }] },
            { name: "img", label: "Photo", options: options(IMAGE_STATE_LABEL) },
            { name: "price", label: "Price", options: options({ none: "No Onespot price", unapproved: "Price set, not approved", approved: "Price approved" }) },
            { name: "listing", label: "Listing", options: options({ published: "Published", draft: "Draft", archived: "Archived", none: "No listing" }) },
            { name: "active", label: "Visibility", options: options({ yes: "Shown to customers", no: "Hidden" }) },
            { name: "dup", label: "Duplicates", options: options({ only: "Possible duplicates only" }) },
          ]}
        />
        {/* keyed by the filters so a filter or page change clears the selection */}
        <FuelxTable key={`${key}|${list.page}`} rows={rows} isAdmin={can(user.role, "catalogue.approve")} filters={filters} total={list.total} />
        <TableCard className="mt-3">
          <Pagination basePath="/admin/fuelx" params={sp} page={list.page} pageCount={list.pageCount} total={list.total} />
        </TableCard>
      </div>
    </div>
  );
}
