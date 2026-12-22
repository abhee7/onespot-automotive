import type { Metadata } from "next";
import Link from "next/link";
import { STICKY_ACTIONS } from "@/components/admin/catalogue-ui";
import { EmptyRow, PageHeader, Pill } from "@/components/admin/common";
import { FamilyTabs } from "@/components/admin/fuelx/ui";
import { Panel, changeFieldLabel, formatChangeValue } from "@/components/admin/powertronic/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { LINES } from "@/lib/ecu/families";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getFuelxBatch, listFuelxBatches, listFuelxChanges } from "@/services/admin/fuelx";
import { first } from "@/services/admin/util";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FuelX import history" };

const KIND_LABEL: Record<string, string> = { SYNC: "Catalogue sync", IMPORT: "Import", IMAGE_UPLOAD: "Photo upload", PUBLISH: "Publish" };
const kindLabel = (k: string) => {
  const s = KIND_LABEL[k] ?? k.replace(/^FUELX_/, "").replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const batchTone = (s: string) => (s === "COMPLETED" ? "green" : s === "FAILED" ? "red" : s === "PARTIAL" ? "amber" : "blue");
const FEEDS = [
  { key: "all", label: "All" },
  { key: "verification", label: "Verification" },
  { key: "price", label: "Prices" },
] as const;

export default async function FuelxHistoryPage({ searchParams }: PageProps<"/admin/fuelx/history">) {
  await requirePermission("catalogue.view");
  const sp = await searchParams;
  const batchId = first(sp.batch);
  const feed = FEEDS.find((f) => f.key === first(sp.feed))?.key ?? "all";
  const [batches, selected, changes] = await Promise.all([listFuelxBatches(db), batchId ? getFuelxBatch(db, batchId) : null, listFuelxChanges(db, feed)]);
  const href = (o: { batch?: string; feed?: string }) => {
    const p = new URLSearchParams(Object.entries(o).filter((e): e is [string, string] => !!e[1] && e[1] !== "all"));
    return `/admin/fuelx/history${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Import history" description="Race Dynamics catalogue syncs, imports and photo uploads with their logs, and recent changes to FuelX records." />
      <FamilyTabs page="history" active="fuelx" />

      <Panel title="Import batches" description="Newest first. The Race Dynamics catalogue sync also covers PowerTRONIC products on the same store.">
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
            {batches.length === 0 && <EmptyRow colSpan={9} message="No FuelX imports yet." />}
            {batches.map((b) => (
              <TableRow key={b.id} data-state={b.id === batchId ? "selected" : undefined}>
                <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(b.startedAt)}</TableCell>
                <TableCell className="whitespace-nowrap">{kindLabel(b.kind)}</TableCell>
                <TableCell>
                  <Pill tone={batchTone(b.status)}>{b.status}</Pill>
                </TableCell>
                <TableCell className="text-right">{b.total}</TableCell>
                <TableCell className="text-right text-success">{b.succeeded}</TableCell>
                <TableCell className={cn("text-right", b.failed > 0 && "text-danger")}>{b.failed}</TableCell>
                <TableCell className="whitespace-nowrap">{b.user?.name ?? "Command line"}</TableCell>
                <TableCell className="max-w-72 whitespace-normal text-text-muted">{b.notes ?? ""}</TableCell>
                <TableCell className={cn("whitespace-nowrap", STICKY_ACTIONS)}>
                  <Link href={href({ batch: b.id, feed })} scroll={false} className="text-xs text-brand hover:underline">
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
          title={selected ? `Log: ${kindLabel(selected.kind)}, ${formatDateTime(selected.startedAt)}` : "Log"}
          description={selected && selected._count.logs > selected.logs.length ? `The first ${selected.logs.length} of ${selected._count.logs} entries` : undefined}
          action={
            <Link href={href({ feed })} scroll={false} className="text-xs text-brand hover:underline">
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
                {selected.logs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(l.createdAt)}</TableCell>
                    <TableCell>
                      <Pill tone={l.level === "ERROR" ? "red" : l.level === "WARN" ? "amber" : "gray"}>{l.level}</Pill>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-medium">{l.action}</TableCell>
                    <TableCell className="max-w-2xl whitespace-normal break-words">{l.message}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      )}

      <Panel
        title="Recent changes to FuelX records"
        description="Newest first, from every edit, bulk action and import."
        action={
          <div className="flex gap-1" role="navigation" aria-label="Change feed filter">
            {FEEDS.map((f) => (
              <Link
                key={f.key}
                href={href({ batch: batchId, feed: f.key })}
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
                  <Link href={`/admin/fuelx/${c.fitment.id}`} className="font-medium hover:text-brand">
                    {c.fitment.manufacturer.name} {c.fitment.modelName}
                    {c.fitment.variant ? ` (${c.fitment.variant})` : ""}
                  </Link>
                  <span className="block text-xs text-text-muted">
                    {LINES[c.fitment.productLine].name} · {c.fitment.yearLabel}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap">{changeFieldLabel(c.field, "fuelx")}</TableCell>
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
  );
}
