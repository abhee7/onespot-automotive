import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CircleAlert, Copy, Cpu, Download, EyeOff, Factory, Globe, History, IndianRupee, ListChecks, Plus, Upload, XCircle } from "lucide-react";
import { PageHeader, Pagination, TableCard } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { FitmentTable, type FitmentRow } from "@/components/admin/powertronic/fitment-table";
import { PowertronicNav } from "@/components/admin/powertronic/ui";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { FITMENT_SOURCE_LABEL, FITMENT_SOURCE_TYPES, FITMENT_STATUSES, FITMENT_STATUS_LABEL } from "@/lib/powertronic/constants";
import { cn } from "@/lib/utils";
import { getFitmentKpis, listFitmentManufacturerOptions, listFitments } from "@/services/admin/powertronic";
import { first, pageParam } from "@/services/admin/util";
import {
  ECU_GENERATION_LABEL,
  ECU_GENERATION_STATUSES,
  MRP_VERIFICATIONS,
  MRP_VERIFICATION_LABEL,
  filtersToQuery,
  parseFitmentFilters,
} from "@/validations/powertronic";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "PowerTRONIC compatibility" };

function Kpi({ label, value, sub, href, icon: Icon, tone }: { label: string; value: number; sub?: string; href: string; icon: typeof Factory; tone?: "warn" | "ok" }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-xl bg-card p-4 shadow-[var(--admin-shadow)] transition-shadow hover:shadow-[0_10px_30px_-12px_rgb(23_80_235_/_0.35)]">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          tone === "warn" ? "bg-warning/15 text-warning" : tone === "ok" ? "bg-success/15 text-success" : "bg-brand-soft text-brand",
        )}
      >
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

export default async function PowertronicListPage({ searchParams }: PageProps<"/admin/powertronic">) {
  const user = await requirePermission("catalogue.view");
  const sp = await searchParams;
  const filters = parseFitmentFilters((k) => first(sp[k]));
  const [list, manufacturers] = await Promise.all([listFitments(db, filters, pageParam(sp.page)), listFitmentManufacturerOptions(db)]);
  const k = await getFitmentKpis(db, list.productId, list.dup);

  const rows: FitmentRow[] = list.items.map((f) => ({
    id: f.id,
    ref: f.ref,
    manufacturer: f.manufacturer.name,
    modelName: f.modelName,
    variant: f.variant,
    yearLabel: f.yearLabel,
    referenceMrp: f.referenceMrp,
    mrpConfirmed: !!f.mrpConfirmedAt,
    mrpVerification: f.mrpVerification,
    pdfPage: f.pdfPage,
    generationStatus: f.generationStatus,
    imageMatchStatus: f.imageMatchStatus,
    listing: f.listingProduct
      ? { id: f.listingProduct.id, sku: f.listingProduct.sku, status: f.listingProduct.status, price: f.listingProduct.price, priceApproved: f.listingProduct.priceApproved }
      : null,
    status: f.status,
    sourceType: f.sourceType,
    lastVerifiedAt: f.lastVerifiedAt?.toISOString() ?? null,
    duplicates: list.dup.get(f.id)?.length ?? 0,
    isActive: f.isActive,
    motorcycle: f.motorcycle?.model ?? null,
  }));

  const exportQs = filtersToQuery(filters);
  const exportHref = `/api/admin/powertronic/export${exportQs ? `?${exportQs}` : ""}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="PowerTRONIC compatibility"
        description="Race Dynamics PowerTRONIC ECU fitment records and their motorcycle-specific listing products. Unverified records are shown to customers as “to be confirmed”; the Onespot price, its approval and publishing live on each listing product."
        actions={
          <>
            {can(user.role, "catalogue.edit") && (
              <Button asChild variant="brand" size="sm">
                <Link href="/admin/powertronic/new">
                  <Plus /> Add motorcycle record
                </Link>
              </Button>
            )}
            {can(user.role, "catalogue.import") && (
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/powertronic/import">
                  <Upload /> Import &amp; sync
                </Link>
              </Button>
            )}
            {can(user.role, "catalogue.export") && (
              <Button asChild variant="outline" size="sm">
                <a href={exportHref} download>
                  <Download /> Export CSV
                </a>
              </Button>
            )}
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/powertronic/history">
                <History /> Import history
              </Link>
            </Button>
          </>
        }
      />

      <PowertronicNav active="records" />

      {!list.productId && (
        <p role="status" className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
          The PowerTRONIC ECU product does not exist yet. Import the PowerTRONIC CSV (or add a record) and it will be created automatically.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Total records" value={k.total} href="/admin/powertronic" icon={ListChecks} />
        <Kpi label="Manufacturers" value={k.manufacturers} href="/admin/powertronic/manufacturers" icon={Factory} />
        <Kpi label="Officially verified" value={k.verified} href="/admin/powertronic?status=OFFICIALLY_VERIFIED" icon={BadgeCheck} tone="ok" />
        <Kpi label="Needs verification" value={k.pending} sub="Incl. source document" href="/admin/powertronic?status=NEEDS_VERIFICATION" icon={CircleAlert} tone={k.pending ? "warn" : undefined} />
        <Kpi label="Discontinued / unsupported" value={k.unavailable} href="/admin/powertronic?status=DISCONTINUED" icon={XCircle} />
        <Kpi label="Possible duplicates" value={k.duplicates} sub={`${k.duplicatePairs} pair${k.duplicatePairs === 1 ? "" : "s"}`} href="/admin/powertronic?dup=only" icon={Copy} tone={k.duplicates ? "warn" : undefined} />
        <Kpi label="Prices awaiting approval" value={k.awaitingApproval} href="/admin/powertronic?price=unapproved" icon={IndianRupee} tone={k.awaitingApproval ? "warn" : undefined} />
        <Kpi label="Inactive" value={k.inactive} sub="Hidden from customers" href="/admin/powertronic?active=no" icon={EyeOff} />
        <Kpi label="Published listings" value={k.published} href="/admin/powertronic?listing=published" icon={Globe} tone="ok" />
        <Kpi
          label="Generation unconfirmed"
          value={k.generationUnconfirmed}
          sub="Needs confirmation / not found"
          href="/admin/powertronic?gen=NEEDS_MANUFACTURER_CONFIRMATION"
          icon={Cpu}
          tone={k.generationUnconfirmed ? "warn" : undefined}
        />
      </div>

      <div>
        <FilterBar
          searchPlaceholder="Search model, manufacturer, ref, notes…"
          filters={[
            { name: "mfr", label: "Manufacturer", options: manufacturers.map((m) => ({ value: m.id, label: m.name })) },
            { name: "status", label: "Status", options: FITMENT_STATUSES.map((s) => ({ value: s, label: FITMENT_STATUS_LABEL[s] })) },
            { name: "source", label: "Source", options: FITMENT_SOURCE_TYPES.map((s) => ({ value: s, label: FITMENT_SOURCE_LABEL[s] })) },
            { name: "gen", label: "Generation", options: ECU_GENERATION_STATUSES.map((s) => ({ value: s, label: ECU_GENERATION_LABEL[s] })) },
            {
              name: "listing",
              label: "Listing",
              options: [
                { value: "published", label: "Published" },
                { value: "draft", label: "Draft (not published)" },
                { value: "none", label: "No listing product" },
              ],
            },
            {
              name: "price",
              label: "Price",
              options: [
                { value: "none", label: "No Onespot price" },
                { value: "unapproved", label: "Price set, not approved" },
                { value: "approved", label: "Price approved" },
              ],
            },
            { name: "mrp", label: "MRP", options: MRP_VERIFICATIONS.map((s) => ({ value: s, label: MRP_VERIFICATION_LABEL[s] })) },
            { name: "dup", label: "Duplicates", options: [{ value: "only", label: "Possible duplicates only" }] },
            {
              name: "active",
              label: "Active",
              options: [
                { value: "yes", label: "Active" },
                { value: "no", label: "Inactive" },
              ],
            },
          ]}
        />
        {/* keyed by the query so a filter/page change clears the selection */}
        <FitmentTable key={`${exportQs}|${list.page}`} rows={rows} isAdmin={can(user.role, "catalogue.approve")} filters={filters} total={list.total} />
        <TableCard className="mt-3">
          <Pagination basePath="/admin/powertronic" params={sp} page={list.page} pageCount={list.pageCount} total={list.total} />
        </TableCard>
      </div>
    </div>
  );
}
