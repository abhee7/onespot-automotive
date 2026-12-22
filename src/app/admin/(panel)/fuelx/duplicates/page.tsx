import type { Metadata } from "next";
import Link from "next/link";
import { STICKY_ACTIONS } from "@/components/admin/catalogue-ui";
import { EmptyRow, PageHeader, Pill, TableCard } from "@/components/admin/common";
import { DuplicateReviewButton } from "@/components/admin/fuelx/record-actions";
import { FamilyTabs, LinePill } from "@/components/admin/fuelx/ui";
import { FitmentStatusPill, ListingStatusPill } from "@/components/admin/powertronic/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { listDuplicatePairs } from "@/services/admin/fuelx";
import { first } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Duplicate review" };

type Pair = Awaited<ReturnType<typeof listDuplicatePairs>>[number];

function RecordCell({ r, base }: { r: Pair["a"]; base: string }) {
  return (
    <TableCell className="min-w-56 max-w-80 whitespace-normal align-top">
      <Link href={`${base}/${r.id}`} className="font-medium hover:text-brand">
        {r.manufacturer.name} {r.modelName}
      </Link>
      <span className="block text-xs text-text-muted">{[r.variant, r.yearLabel].filter(Boolean).join(" · ")}</span>
      <span className="mt-1 flex flex-wrap items-center gap-1">
        {r.productLine !== "POWERTRONIC" && <LinePill line={r.productLine} />}
        <FitmentStatusPill status={r.status} />
        <ListingStatusPill status={r.listingProduct?.status} />
        {!r.isActive && <Pill>Hidden</Pill>}
      </span>
      <span className="mt-1 block font-mono text-[11px] text-text-muted">{r.ref}</span>
    </TableCell>
  );
}

export default async function DuplicatesPage({ searchParams }: PageProps<"/admin/fuelx/duplicates">) {
  const user = await requirePermission("catalogue.view");
  const isAdmin = can(user.role, "catalogue.approve");
  const family = first((await searchParams).family) === "powertronic" ? "powertronic" : "fuelx";
  const pairs = await listDuplicatePairs(db, family);
  const open = pairs.filter((p) => !p.reviewed);
  const base = `/admin/${family}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Duplicates"
        description="Records of the same product with the same manufacturer, model and configuration and overlapping years. An open pair blocks publishing of both. Records are never merged or deleted here."
      />
      <FamilyTabs page="duplicates" active={family} />
      <p className="text-sm text-text-muted">
        {open.length} to review, {pairs.length - open.length} reviewed and kept.
        {!isAdmin && " Only an admin can review a pair."}
      </p>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Record</TableHead>
              <TableHead>Possible duplicate</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead className={STICKY_ACTIONS}>Review</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pairs.length === 0 && <EmptyRow colSpan={4} message="No possible duplicates." />}
            {[...open, ...pairs.filter((p) => p.reviewed)].map((p) => (
              <TableRow key={`${p.a.id}-${p.b.id}`}>
                <RecordCell r={p.a} base={base} />
                <RecordCell r={p.b} base={base} />
                <TableCell className="min-w-48 max-w-72 whitespace-normal align-top text-xs text-text-muted">
                  {p.reason}
                  {p.reviewed && p.review && (
                    <span className="mt-1 block">
                      Kept by {p.review.by ?? "an admin"} on {formatDateTime(p.review.at)}
                      {p.review.note ? `: ${p.review.note}` : ""}
                    </span>
                  )}
                </TableCell>
                <TableCell className={STICKY_ACTIONS}>
                  <span className="flex flex-col items-end gap-1">
                    {p.reviewed ? <Pill tone="green">Both kept</Pill> : <Pill tone="orange">To review</Pill>}
                    {isAdmin && <DuplicateReviewButton a={p.a.id} b={p.b.id} reviewed={p.reviewed} />}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  );
}
