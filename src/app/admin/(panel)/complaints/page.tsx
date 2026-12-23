import type { Metadata } from "next";
import Link from "next/link";
import { Eye } from "lucide-react";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { EmptyRow, PageHeader, Pagination, Pill, TableCard } from "@/components/admin/common";
import { ComplaintStatusBadge, ComplaintTypeBadge, complaintStatusLabel } from "@/components/admin/complaint-badges";
import { FilterBar } from "@/components/admin/filter-bar";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { COMPLAINT_STATUSES, COMPLAINT_TYPES, COMPLAINT_TYPE_LABELS, RESOLUTION_LABELS, type ResolutionKey } from "@/lib/complaints/rules";
import { formatDateTime } from "@/lib/format";
import { listComplaints } from "@/services/admin/complaints";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Problem reports" };

export default async function ComplaintsPage({ searchParams }: PageProps<"/admin/complaints">) {
  await requirePermission("complaints.view");
  const sp = await searchParams;
  const { items, page, pageCount, total } = await listComplaints(sp);
  return (
    <>
      <PageHeader
        title="Problem reports"
        description="Damaged, defective, wrong or missing items reported by customers. Nothing is approved or refunded automatically: review the evidence and record a decision."
        actions={<AutoRefresh signals={[{ value: total, message: "New problem report — {n} new" }]} />}
      />
      <FilterBar
        searchPlaceholder="Reference, order no. or name…"
        filters={[
          { name: "status", label: "Status", options: [{ value: "OPEN", label: "All open" }, ...COMPLAINT_STATUSES.map((s) => ({ value: s, label: complaintStatusLabel(s) }))] },
          { name: "type", label: "Type", options: COMPLAINT_TYPES.map((t) => ({ value: t, label: COMPLAINT_TYPE_LABELS[t] })) },
          { name: "review", label: "Review", options: [{ value: "1", label: "Needs manual review" }] },
        ]}
      />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Report</TableHead>
              <TableHead>Order</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Reported</TableHead>
              <TableHead className="text-right">Files</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">View</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <EmptyRow colSpan={7} message="No problem reports match these filters." />}
            {items.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/admin/complaints/${c.id}`} className="font-medium hover:text-brand">
                    {c.reference}
                  </Link>
                  <p className="text-xs text-text-muted">{c.contactName}</p>
                </TableCell>
                <TableCell>
                  {c.order.orderNumber}
                  {c.order.isDemo && (
                    <span className="ml-1.5">
                      <Pill tone="orange">Demo</Pill>
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <ComplaintTypeBadge type={c.type} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-text-muted">
                  {formatDateTime(c.createdAt)}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {c.reportedLate && <Pill tone="amber">After 48 h</Pill>}
                    {c.needsManualReview && <Pill tone="violet">Manual review</Pill>}
                  </div>
                </TableCell>
                <TableCell className="text-right">{c._count.evidence}</TableCell>
                <TableCell>
                  <ComplaintStatusBadge status={c.status} />
                  {c.resolution && <p className="mt-1 text-xs text-text-muted">{RESOLUTION_LABELS[c.resolution as ResolutionKey]}</p>}
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="icon-sm" aria-label={`View report ${c.reference}`}>
                    <Link href={`/admin/complaints/${c.id}`}>
                      <Eye />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination basePath="/admin/complaints" params={sp} page={page} pageCount={pageCount} total={total} />
      </TableCard>
    </>
  );
}
