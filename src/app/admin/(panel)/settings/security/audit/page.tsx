import type { Metadata } from "next";
import { EmptyRow, PageHeader, Pagination, Pill, TableCard } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { SecurityTabs } from "@/components/admin/security/security-tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/format";
import { listAuditLog } from "@/services/admin/security";
import { auditFilterSchema } from "@/validations/security";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Audit log" };

const SEVERITY_TONE = { INFO: "gray", WARNING: "amber", ALERT: "red" } as const;
const RESULT_TONE = { SUCCESS: "green", FAILURE: "red", DENIED: "orange" } as const;
const word = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export default async function AuditPage({ searchParams }: PageProps<"/admin/settings/security/audit">) {
  const user = await requirePermission("security.audit");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const filter = auditFilterSchema.parse({ q: one(sp.q) ?? "", action: one(sp.action) ?? "", severity: one(sp.severity) ?? "", result: one(sp.result) ?? "", page: one(sp.page) ?? 1 });
  const log = await listAuditLog(filter);

  return (
    <>
      <PageHeader title="Audit log" description="Every sign-in, refusal and sensitive change, newest first. Entries cannot be edited or deleted here." />
      <SecurityTabs role={user.role} active="audit" />
      <FilterBar
        searchPlaceholder="Summary, record id or reference…"
        filters={[
          { name: "action", label: "Action", options: log.actions.map((a) => ({ value: a, label: a })) },
          { name: "severity", label: "Severity", options: ["INFO", "WARNING", "ALERT"].map((v) => ({ value: v, label: word(v) })) },
          { name: "result", label: "Result", options: ["SUCCESS", "FAILURE", "DENIED"].map((v) => ({ value: v, label: word(v) })) },
        ]}
      />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Person</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Result</TableHead>
              <TableHead>Summary</TableHead>
              <TableHead>Record</TableHead>
              <TableHead>IP / reference</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {log.rows.length === 0 && <EmptyRow colSpan={7} message="No entries match these filters." />}
            {log.rows.map((r) => (
              <TableRow key={r.id} className="align-top">
                <TableCell className="whitespace-nowrap text-xs">{formatDateTime(r.createdAt)}</TableCell>
                <TableCell className="text-sm">
                  {r.actorName ?? <span className="text-text-muted">Not signed in</span>}
                  {r.actorRole && <span className="block text-xs text-text-muted">{ROLE_LABELS[r.actorRole as keyof typeof ROLE_LABELS] ?? r.actorRole}</span>}
                </TableCell>
                <TableCell>
                  <span className="font-mono text-xs">{r.action}</span>
                  <Pill tone={SEVERITY_TONE[r.severity as keyof typeof SEVERITY_TONE] ?? "gray"} className="mt-1 block w-fit">
                    {word(r.severity)}
                  </Pill>
                </TableCell>
                <TableCell>
                  <Pill tone={RESULT_TONE[r.result as keyof typeof RESULT_TONE] ?? "gray"}>{word(r.result)}</Pill>
                </TableCell>
                <TableCell className="min-w-56 max-w-96 whitespace-normal text-sm">
                  {r.summary ?? "—"}
                  {r.data != null && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-brand">Details</summary>
                      <pre className="mt-1 max-h-48 overflow-auto rounded-sm bg-surface-2 p-2 text-[11px]">{JSON.stringify(r.data, null, 2)}</pre>
                    </details>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {r.entity ?? "—"}
                  {r.entityId && <span className="block break-all font-mono text-[11px] text-text-muted">{r.entityId}</span>}
                </TableCell>
                <TableCell className="text-xs">
                  {r.ip ?? "—"}
                  {r.requestId && <span className="block break-all font-mono text-[11px] text-text-muted">{r.requestId}</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination basePath="/admin/settings/security/audit" params={sp} page={filter.page} pageCount={log.pages} total={log.total} />
      </TableCard>
    </>
  );
}
