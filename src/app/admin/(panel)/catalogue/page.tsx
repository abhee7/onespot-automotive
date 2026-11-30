import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { AuthorizationDialog, SyncAndExport } from "@/components/admin/catalogue-header-actions";
import { CatalogueTable } from "@/components/admin/catalogue-table";
import { STAGED_STATUS_LABEL } from "@/components/admin/catalogue-ui";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { EmptyRow, PageHeader, Pagination, Pill, TableCard } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCatalogueSummary, listBatches, listLogs, listStaged } from "@/services/admin/catalogue/queries";
import { getStagedRowExtras, isCloudinaryConfigured, listReviewFlags } from "@/services/admin/catalogue-view";
import { first } from "@/services/admin/util";
import type { CatalogueImportStatus } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Catalogue import" };

const STATUS_TABS = ["DISCOVERED", "EXTRACTED", "NEEDS_REVIEW", "IMAGE_PERMISSION_PENDING", "READY_TO_IMPORT", "IMPORTED", "PUBLISHED", "FAILED"] as const;
const ALL_STATUSES = [...STATUS_TABS, "ARCHIVED"] as string[];

function href(params: Record<string, string | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  const qs = sp.toString();
  return qs ? `/admin/catalogue?${qs}` : "/admin/catalogue";
}

export default async function CataloguePage({ searchParams }: PageProps<"/admin/catalogue">) {
  const user = await requireUser();
  const sp = await searchParams;
  const view = first(sp.view) === "batches" ? "batches" : first(sp.view) === "log" ? "log" : "staged";
  const summary = await getCatalogueSummary(db);

  const viewLink = (v: string, label: string) => (
    <Link
      href={href({ view: v === "staged" ? undefined : v })}
      className={cn("border-b-2 px-3 py-2 text-sm font-medium", view === v ? "border-brand text-foreground" : "border-transparent text-text-muted hover:text-foreground")}
    >
      {label}
    </Link>
  );

  const tab = first(sp.tab) ?? "all";
  const exportStatus = ALL_STATUSES.includes(tab) ? tab : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Catalogue import"
        description="Stage products from the supplier extract, review them, import as drafts, then publish with Onespot pricing and uploaded images."
        actions={
          <>
            <AutoRefresh intervalSec={15} />
            <SyncAndExport status={exportStatus} />
          </>
        }
      />

      <SourceCard summary={summary} isAdmin={user.role === "ADMIN"} />

      <div className="flex gap-1 border-b border-border" role="navigation" aria-label="Catalogue views">
        {viewLink("staged", `Staged products (${summary.totalStaged})`)}
        {viewLink("batches", "Batches")}
        {viewLink("log", "Activity log")}
      </div>

      {view === "batches" ? <BatchesView /> : view === "log" ? <LogView sp={sp} /> : <StagedView sp={sp} summary={summary} tab={tab} isAdmin={user.role === "ADMIN"} />}
    </div>
  );
}

type Summary = Awaited<ReturnType<typeof getCatalogueSummary>>;

function SourceCard({ summary, isAdmin }: { summary: Summary; isAdmin: boolean }) {
  const s = summary.source;
  const b = summary.lastBatch;
  const yesNo = (v: boolean) => (v ? <Pill tone="green"><CheckCircle2 className="size-3" /> Authorised</Pill> : <Pill tone="amber"><XCircle className="size-3" /> Not authorised</Pill>);
  return (
    <TableCard>
      <div className="grid gap-4 p-5 md:grid-cols-[1.2fr_1fr_1.4fr]">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-text-muted">Source</p>
          {s ? (
            <>
              <p className="mt-1 text-lg font-semibold">{s.name}</p>
              <a href={s.baseUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 truncate text-sm text-brand hover:underline">
                {s.baseUrl} <ExternalLink className="size-3" />
              </a>
            </>
          ) : (
            <p className="mt-1 text-sm text-text-muted">No source registered yet. Run &ldquo;Sync from extract&rdquo; to create it.</p>
          )}
          <p className="mt-3 text-sm">
            <span className="font-heading text-2xl font-bold">{summary.totalStaged}</span> <span className="text-text-muted">staged products</span>
          </p>
          {b && (
            <p className="mt-1 text-xs text-text-muted">
              Last batch: {b.kind} · {b.status} · {b.succeeded}/{b.total} ok · {formatDateTime(b.startedAt)}
            </p>
          )}
        </div>
        <div className="space-y-1.5 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-text-muted">Overview</p>
          <p>
            Duplicates to resolve: <b>{summary.duplicates}</b>
          </p>
          <p>
            Re-sync conflicts: <b>{summary.conflicts}</b>
          </p>
          <p>
            Products: <b>{summary.productsByStatus.DRAFT ?? 0}</b> draft · <b>{summary.productsByStatus.NEEDS_REVIEW ?? 0}</b> review · <b>{summary.productsByStatus.PUBLISHED ?? 0}</b> published
          </p>
          <p>
            Images uploaded: <b>{summary.imagesByPermission.UPLOADED ?? 0}</b> · awaiting permission: <b>{(summary.imagesByPermission.AWAITING_PERMISSION ?? 0) + (summary.imagesByPermission.SOURCE_REFERENCE ?? 0)}</b>
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-text-muted">Authorisation</p>
            {isAdmin && s ? (
              <AuthorizationDialog imagesAuthorized={s.imagesAuthorized} descriptionsAuthorized={s.descriptionsAuthorized} note={s.authorizationNote ?? ""} />
            ) : (
              !isAdmin && <span className="text-xs text-text-muted">Read-only · Admin can edit</span>
            )}
          </div>
          {s ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span>Images</span> {yesNo(s.imagesAuthorized)} <span>Descriptions</span> {yesNo(s.descriptionsAuthorized)}
              </div>
              <p className="text-text-muted">{s.authorizationNote ? s.authorizationNote : "No authorisation note recorded."}</p>
              <p className="text-xs text-text-muted">{s.authorizedAt ? `Recorded ${formatDateTime(s.authorizedAt)}` : "No authorisation recorded yet."}</p>
            </>
          ) : null}
        </div>
      </div>
    </TableCard>
  );
}

async function StagedView({ sp, summary, tab, isAdmin }: { sp: Record<string, string | string[] | undefined>; summary: Summary; tab: string; isAdmin: boolean }) {
  const isStatus = ALL_STATUSES.includes(tab);
  const page = Number.parseInt(first(sp.page) ?? "1", 10) || 1;
  const list = await listStaged(db, {
    status: isStatus ? (tab as CatalogueImportStatus) : undefined,
    duplicate: tab === "duplicates" ? true : undefined,
    q: first(sp.q),
    flag: first(sp.flag),
    page,
  });
  const [extras, flags] = await Promise.all([
    getStagedRowExtras(
      list.items.map((i) => i.id),
      list.items.flatMap((i) => (i.productId ? [i.productId] : [])),
    ),
    listReviewFlags(),
  ]);
  const rows = list.items.map((r) => ({
    id: r.id,
    title: r.title,
    handle: r.handle,
    vendor: r.vendor,
    status: r.status as string,
    reviewFlags: r.reviewFlags,
    variantCount: r.variantCount,
    imageCount: r.imageCount,
    priceMin: r.sourcePriceMin,
    priceMax: r.sourcePriceMax,
    duplicateOfId: r.duplicateOfId,
    productId: r.productId,
    error: r.error,
    thumb: extras.byId[r.id]?.thumb ?? null,
    fitment: extras.byId[r.id]?.fitment ?? 0,
    product: r.productId ? (extras.products[r.productId] ?? null) : null,
  }));

  const tabLink = (key: string, label: string, count?: number) => (
    <Link
      key={key}
      href={href({ tab: key === "all" ? undefined : key })}
      className={cn("whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium", tab === key ? "bg-brand text-white" : "text-text-muted hover:bg-brand-soft hover:text-brand")}
    >
      {label}
      {count !== undefined && <span className="ml-1.5 text-xs opacity-80">{count}</span>}
    </Link>
  );

  return (
    <>
      <div className="flex gap-1 overflow-x-auto pb-1" role="navigation" aria-label="Status tabs">
        {tabLink("all", "All", summary.totalStaged)}
        {STATUS_TABS.map((s) => tabLink(s, STAGED_STATUS_LABEL[s], summary.byStatus[s] ?? 0))}
        {tabLink("duplicates", "Duplicates", summary.duplicates)}
        {tabLink("ARCHIVED", "More · Archived", summary.byStatus.ARCHIVED ?? 0)}
      </div>
      <FilterBar
        searchPlaceholder="Search title, handle or source ID…"
        filters={[{ name: "flag", label: "Flag", options: flags.map((f) => ({ value: f, label: f.replace(/_/g, " ") })) }]}
      />
      <CatalogueTable rows={rows} cloudinary={isCloudinaryConfigured()} readyCount={summary.byStatus.READY_TO_IMPORT ?? 0} isAdmin={isAdmin} />
      <TableCard>
        <Pagination basePath="/admin/catalogue" params={sp} page={list.page} pageCount={list.pages} total={list.total} />
      </TableCard>
    </>
  );
}

async function BatchesView() {
  const batches = await listBatches(db, 100);
  const tone = (s: string) => (s === "COMPLETED" ? "green" : s === "FAILED" ? "red" : s === "PARTIAL" ? "amber" : "blue");
  return (
    <TableCard>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Kind</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Processed</TableHead>
            <TableHead className="text-right">Succeeded</TableHead>
            <TableHead className="text-right">Failed</TableHead>
            <TableHead>User</TableHead>
            <TableHead>Started</TableHead>
            <TableHead>Notes</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {batches.length === 0 && <EmptyRow colSpan={10} message="No batches yet. Run a sync to start." />}
          {batches.map((b) => (
            <TableRow key={b.id}>
              <TableCell className="font-medium">{b.kind}</TableCell>
              <TableCell>
                <Pill tone={tone(b.status)}>{b.status}</Pill>
              </TableCell>
              <TableCell className="text-right">{b.total}</TableCell>
              <TableCell className="text-right">{b.processed}</TableCell>
              <TableCell className="text-right text-success">{b.succeeded}</TableCell>
              <TableCell className={cn("text-right", b.failed > 0 && "text-danger")}>{b.failed}</TableCell>
              <TableCell className="text-text-muted">{b.user?.name ?? "—"}</TableCell>
              <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(b.startedAt)}</TableCell>
              <TableCell className="max-w-48 truncate text-text-muted">{b.notes ?? ""}</TableCell>
              <TableCell>
                <Link href={href({ view: "log", batch: b.id })} className="text-xs text-brand hover:underline">
                  View log
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableCard>
  );
}

async function LogView({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const lvl = first(sp.level);
  const level = lvl === "INFO" || lvl === "WARN" || lvl === "ERROR" ? lvl : undefined;
  const batchId = first(sp.batch);
  const page = Number.parseInt(first(sp.page) ?? "1", 10) || 1;
  const [logs, batches] = await Promise.all([listLogs(db, { level, batchId, page }), listBatches(db, 50)]);
  return (
    <>
      <FilterBar
        hideSearch
        filters={[
          { name: "level", label: "Level", options: ["INFO", "WARN", "ERROR"].map((l) => ({ value: l, label: l })) },
          { name: "batch", label: "Batch", options: batches.map((b) => ({ value: b.id, label: `${b.kind} · ${formatDateTime(b.startedAt)}` })) },
        ]}
      />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Level</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Message</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.items.length === 0 && <EmptyRow colSpan={5} message="No log entries match." />}
            {logs.items.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(l.createdAt)}</TableCell>
                <TableCell>
                  <Pill tone={l.level === "ERROR" ? "red" : l.level === "WARN" ? "amber" : "gray"}>{l.level}</Pill>
                </TableCell>
                <TableCell className="font-medium">{l.action}</TableCell>
                <TableCell className="max-w-xl whitespace-normal">{l.message}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {l.sourceProductId && (
                    <Link href={`/admin/catalogue/${l.sourceProductId}`} className="mr-3 text-xs text-brand hover:underline">
                      Staged row
                    </Link>
                  )}
                  {l.productId && (
                    <Link href={`/admin/products/${l.productId}`} className="text-xs text-brand hover:underline">
                      Product
                    </Link>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination basePath="/admin/catalogue" params={sp} page={logs.page} pageCount={logs.pages} total={logs.total} />
      </TableCard>
    </>
  );
}
