import type { Metadata } from "next";
import Link from "next/link";
import { STICKY_ACTIONS } from "@/components/admin/catalogue-ui";
import { EmptyRow, PageHeader, Pill } from "@/components/admin/common";
import { FamilyTabs } from "@/components/admin/fuelx/ui";
import { Panel, PowertronicNav, changeFieldLabel, formatChangeValue } from "@/components/admin/powertronic/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listBatchLogs, listPowertronicBatchKinds, listPowertronicBatches, listRecentChanges } from "@/services/admin/powertronic";
import { first } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "PowerTRONIC history" };

/** Labels for the PowerTRONIC ImportBatch kinds (unknown POWERTRONIC_* kinds are shown as-is). */
const KIND_LABEL: Record<string, string> = {
  POWERTRONIC_IMPORT: "Import / PDF / matching",
  POWERTRONIC_LISTINGS: "Listing sync",
  POWERTRONIC_IMAGE_IMPORT: "Images",
};
const kindLabel = (k: string) => KIND_LABEL[k] ?? k.replace(/^POWERTRONIC_/, "").replace(/_/g, " ").toLowerCase();

const batchTone = (s: string) => (s === "COMPLETED" ? "green" : s === "FAILED" ? "red" : s === "PARTIAL" ? "amber" : "blue");
const FEEDS = [
  { key: "all", label: "All" },
  { key: "verification", label: "Verification" },
  { key: "price", label: "Prices" },
] as const;

export default async function PowertronicHistoryPage({ searchParams }: PageProps<"/admin/powertronic/history">) {
  await requirePermission("catalogue.view");
  const sp = await searchParams;
  const batchId = first(sp.batch);
  const feedParam = first(sp.feed);
  const feed = feedParam === "verification" || feedParam === "price" ? feedParam : "all";
  const kinds = await listPowertronicBatchKinds(db);
  const kindParam = first(sp.kind);
  const kind = kindParam && kinds.includes(kindParam) ? kindParam : undefined;
  const [batches, selected, changes] = await Promise.all([
    listPowertronicBatches(db, 50, kind),
    batchId ? listBatchLogs(db, batchId) : Promise.resolve(null),
    listRecentChanges(db, feed),
  ]);
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries(o).filter((e): e is [string, string] => !!e[1]));
    const s = p.toString();
    return `/admin/powertronic/history${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="PowerTRONIC import & change history" description="Every PowerTRONIC import batch with its log, and a feed of recent verification and price changes." />
      <FamilyTabs page="history" active="powertronic" />
      <PowertronicNav active="history" />
      <div className="space-y-5">
        <Panel
          title="Import batches"
          description="Dataset and CSV imports, PDF provenance, official matching, listing syncs and image imports."
          action={
            <div className="flex flex-wrap gap-1" role="navigation" aria-label="Batch kind filter">
              {[undefined, ...kinds].map((k) => (
                <Link
                  key={k ?? "all"}
                  href={qs({ kind: k, feed: feed !== "all" ? feed : undefined })}
                  scroll={false}
                  className={cn("rounded-full px-2.5 py-1 text-xs font-medium", kind === k ? "bg-brand text-white" : "text-text-muted hover:bg-brand-soft hover:text-brand")}
                >
                  {k ? kindLabel(k) : "All"}
                </Link>
              ))}
            </div>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Started</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Rows</TableHead>
                <TableHead className="text-right">Succeeded</TableHead>
                <TableHead className="text-right">Failed</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className={STICKY_ACTIONS}>Log</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.length === 0 && <EmptyRow colSpan={9} message="No PowerTRONIC imports yet." />}
              {batches.map((b) => (
                <TableRow key={b.id} data-state={b.id === batchId ? "selected" : undefined}>
                  <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(b.startedAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Pill tone={b.kind === "POWERTRONIC_LISTINGS" ? "violet" : b.kind === "POWERTRONIC_IMAGE_IMPORT" ? "blue" : "gray"}>{kindLabel(b.kind)}</Pill>
                  </TableCell>
                  <TableCell>
                    <Pill tone={batchTone(b.status)}>{b.status}</Pill>
                  </TableCell>
                  <TableCell className="text-right">{b.total}</TableCell>
                  <TableCell className="text-right text-success">{b.succeeded}</TableCell>
                  <TableCell className={cn("text-right", b.failed > 0 && "text-danger")}>{b.failed}</TableCell>
                  <TableCell className="whitespace-nowrap">{b.user?.name ?? "CLI / system"}</TableCell>
                  <TableCell className="max-w-72 whitespace-normal text-text-muted">{b.notes ?? ""}</TableCell>
                  <TableCell className={cn("whitespace-nowrap", STICKY_ACTIONS)}>
                    <Link href={qs({ batch: b.id, kind, feed: feed !== "all" ? feed : undefined })} className="text-xs text-brand hover:underline" scroll={false}>
                      View log ({b._count.logs})
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>

        {batchId && (
          <Panel
            title={selected ? `Batch log · ${kindLabel(selected.batch.kind)} · ${formatDateTime(selected.batch.startedAt)}` : "Batch log"}
            description={selected ? `${selected.batch.notes ?? ""} · by ${selected.batch.user?.name ?? "CLI / system"}` : undefined}
            action={
              <Link href={qs({ kind, feed: feed !== "all" ? feed : undefined })} className="text-xs text-brand hover:underline">
                Close
              </Link>
            }
          >
            {!selected ? (
              <p className="px-4 py-3 text-sm text-text-muted">That batch was not found.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Message</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selected.logs.length === 0 && <EmptyRow colSpan={4} message="This batch has no log entries." />}
                  {selected.logs.map((l) => {
                    const fid = l.data && typeof l.data === "object" && "fitmentId" in l.data ? String((l.data as { fitmentId: unknown }).fitmentId) : null;
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(l.createdAt)}</TableCell>
                        <TableCell>
                          <Pill tone={l.level === "ERROR" ? "red" : l.level === "WARN" ? "amber" : "gray"}>{l.level}</Pill>
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-medium">{l.action}</TableCell>
                        <TableCell className="max-w-2xl whitespace-normal break-words">
                          {l.message}
                          {fid && (
                            <Link href={`/admin/powertronic/${fid}`} className="ml-2 text-xs text-brand hover:underline">
                              Open record
                            </Link>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Panel>
        )}

        <Panel
          title="Recent verification & price changes"
          description="Newest first, from every edit, bulk action and import."
          action={
            <div className="flex gap-1" role="navigation" aria-label="Change feed filter">
              {FEEDS.map((f) => (
                <Link
                  key={f.key}
                  href={qs({ batch: batchId, kind, feed: f.key !== "all" ? f.key : undefined })}
                  scroll={false}
                  className={cn("rounded-full px-2.5 py-1 text-xs font-medium", feed === f.key ? "bg-brand text-white" : "text-text-muted hover:bg-brand-soft hover:text-brand")}
                >
                  {f.label}
                </Link>
              ))}
            </div>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Record</TableHead>
                <TableHead>Field</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {changes.length === 0 && <EmptyRow colSpan={7} message="No changes yet." />}
              {changes.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(c.createdAt)}</TableCell>
                  <TableCell className="min-w-48 max-w-72 whitespace-normal">
                    <Link href={`/admin/powertronic/${c.fitment.id}`} className="font-medium hover:text-brand">
                      {c.fitment.manufacturer.name} {c.fitment.modelName}
                      {c.fitment.variant ? ` (${c.fitment.variant})` : ""}
                    </Link>
                    <span className="block text-xs text-text-muted">{c.fitment.yearLabel}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{changeFieldLabel(c.field)}</TableCell>
                  <TableCell className="max-w-48 whitespace-normal break-words text-text-muted">{formatChangeValue(c.field, c.oldValue)}</TableCell>
                  <TableCell className="max-w-48 whitespace-normal break-words">{formatChangeValue(c.field, c.newValue)}</TableCell>
                  <TableCell className="whitespace-nowrap">{c.user?.name ?? (c.batchId ? "Import" : "System")}</TableCell>
                  <TableCell className="max-w-64 whitespace-normal break-words text-xs text-text-muted">{c.note ?? ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </div>
    </>
  );
}
