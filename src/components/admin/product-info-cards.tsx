import { ExternalLink } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { htmlToText } from "@/services/admin/catalogue/normalise";
import { Section } from "./form-bits";

export function ProvenanceCard({ source }: { source: { name: string; url: string; productId: string | null; extractedAt: string | null; descriptionHtml: string | null; stagedId: string | null } }) {
  const text = htmlToText(source.descriptionHtml);
  return (
    <Section title="Source provenance" description="Where this product came from. Source data is reference only — never shown as Onespot data.">
      <dl className="space-y-2 text-sm">
        <div className="grid grid-cols-[100px_1fr] gap-2">
          <dt className="text-text-muted">Source</dt>
          <dd>{source.name}</dd>
        </div>
        <div className="grid grid-cols-[100px_1fr] gap-2">
          <dt className="text-text-muted">URL</dt>
          <dd className="min-w-0">
            <a href={source.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-start gap-1 break-all text-brand hover:underline">
              {source.url} <ExternalLink className="mt-0.5 size-3 shrink-0" />
            </a>
          </dd>
        </div>
        <div className="grid grid-cols-[100px_1fr] gap-2">
          <dt className="text-text-muted">Source ID</dt>
          <dd>{source.productId ?? "—"}</dd>
        </div>
        <div className="grid grid-cols-[100px_1fr] gap-2">
          <dt className="text-text-muted">Extracted</dt>
          <dd>{source.extractedAt ? formatDateTime(source.extractedAt) : "—"}</dd>
        </div>
        {source.stagedId && (
          <div className="grid grid-cols-[100px_1fr] gap-2">
            <dt className="text-text-muted">Staged row</dt>
            <dd>
              <a href={`/admin/catalogue/${source.stagedId}`} className="text-brand hover:underline">
                Open in Catalogue import
              </a>
            </dd>
          </div>
        )}
      </dl>
      <details className="rounded-sm border border-line bg-surface-2/40 p-3 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-text-muted">Source description (read-only)</summary>
        <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-line text-xs">{text || "No description in the source."}</p>
      </details>
    </Section>
  );
}

const FIELD_LABEL: Record<string, string> = { price: "Price", compareAtPrice: "MRP", purchaseCost: "Purchase cost", priceApproved: "Price approved" };

export function PriceHistoryTable({
  rows,
}: {
  rows: { id: string; at: string; field: string; oldValue: number | null; newValue: number | null; note: string | null; by: string | null; variant: string | null }[];
}) {
  const fmt = (field: string, v: number | null) => (v == null ? "—" : field === "priceApproved" ? (v ? "Yes" : "No") : `₹${v.toLocaleString("en-IN")}`);
  return (
    <Section title="Price history">
      {rows.length === 0 ? (
        <p className="text-sm text-text-muted">No price changes recorded yet.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Field</TableHead>
                <TableHead className="text-right">From</TableHead>
                <TableHead className="text-right">To</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(r.at)}</TableCell>
                  <TableCell>
                    {FIELD_LABEL[r.field] ?? r.field}
                    {r.variant && <span className="block text-xs text-text-muted">{r.variant}</span>}
                  </TableCell>
                  <TableCell className="text-right text-text-muted">{fmt(r.field, r.oldValue)}</TableCell>
                  <TableCell className="text-right font-heading">{fmt(r.field, r.newValue)}</TableCell>
                  <TableCell className="text-text-muted">{r.by ?? "—"}</TableCell>
                  <TableCell className="max-w-56 whitespace-normal text-xs text-text-muted">{r.note ?? ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Section>
  );
}
