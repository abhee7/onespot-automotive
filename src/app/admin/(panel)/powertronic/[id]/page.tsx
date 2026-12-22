import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Copy, ExternalLink } from "lucide-react";
import { EmptyRow, PageHeader, Pill } from "@/components/admin/common";
import { EvidencePanel } from "@/components/admin/fuelx/evidence-panel";
import { DuplicateReviewButton } from "@/components/admin/fuelx/record-actions";
import { FitmentForm } from "@/components/admin/powertronic/fitment-form";
import { GenerationEditor, ListingPanel } from "@/components/admin/powertronic/record-panels";
import {
  FitmentStatusPill,
  GenerationPill,
  ImageMatchPill,
  ListingStatusPill,
  Money,
  MrpVerificationPill,
  Panel,
  PowertronicNav,
  changeFieldLabel,
  formatChangeValue,
  sourceLabel,
} from "@/components/admin/powertronic/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { provesCompatibility } from "@/lib/ecu/evidence";
import { formatDateTime, formatINR } from "@/lib/format";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { duplicatesOf, listEvidence } from "@/services/admin/fuelx";
import { getFitmentDetail, getFitmentFormOptions, toFitmentFormInput } from "@/services/admin/powertronic";
import { isOfficialSourceUrl } from "@/validations/powertronic";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "PowerTRONIC record" };

/** Loose comparison for PDF text vs display text: case, whitespace and dash style are formatting, not content. */
function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‐-―−-]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function PdfText({ label, printed, display }: { label: string; printed: string | null; display: string }) {
  const same = printed !== null && printed.trim() === display.trim();
  const formattingOnly = printed !== null && !same && normaliseText(printed) === normaliseText(display);
  return (
    <>
      <dt className="text-text-muted">{label}</dt>
      <dd className="min-w-0">
        {printed === null ? (
          <span className="text-text-muted">—</span>
        ) : (
          <span className={same ? undefined : formattingOnly ? "rounded bg-surface-2 px-1" : "rounded bg-warning/15 px-1 text-warning"}>
            <span className="whitespace-pre-wrap break-words font-mono text-xs">{printed}</span>
          </span>
        )}
        {printed !== null && !same && (
          <span className="block text-[11px] text-text-muted">
            {formattingOnly ? "Formatting differs from" : "Differs from"} display: <span className="font-medium">{display}</span>
          </span>
        )}
      </dd>
    </>
  );
}

export default async function FitmentDetailPage({ params }: PageProps<"/admin/powertronic/[id]">) {
  const user = await requirePermission("catalogue.view");
  const { id } = await params;
  const [detail, options] = await Promise.all([getFitmentDetail(db, id), getFitmentFormOptions(db)]);
  if (!detail) notFound();
  const { fitment: f, publish, priceLog } = detail;
  if (f.productLine !== "POWERTRONIC") redirect(`/admin/fuelx/${f.id}`); // FuelX records have their own page and actions
  const [evidence, duplicates] = await Promise.all([listEvidence(db, f.id), duplicatesOf(db, f.id, "powertronic")]);
  const openDuplicates = duplicates.filter((d) => !d.reviewed).length;
  const isAdmin = can(user.role, "catalogue.approve");
  const l = f.listingProduct;

  const side = (
    <>
      <Panel title="PDF provenance & MRP" description="Read-only: from the Race Dynamics price-list PDF import and the official-site matching.">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
          <dt className="text-text-muted">PDF file</dt>
          <dd className="break-words">{f.pdfFile ?? "—"}</dd>
          <dt className="text-text-muted">Page</dt>
          <dd>{f.pdfPage ?? "—"}</dd>
          <dt className="text-text-muted">Extracted</dt>
          <dd>{f.priceExtractedAt ? formatDateTime(f.priceExtractedAt) : "—"}</dd>
          <dt className="text-text-muted">Currency</dt>
          <dd>{f.currency}</dd>
          <dt className="text-text-muted">Reference MRP</dt>
          <dd>
            <Money value={f.referenceMrp} /> {f.mrpConfirmedAt && <span className="text-xs text-success">Confirmed {formatDateTime(f.mrpConfirmedAt)}</span>}
          </dd>
          <dt className="text-text-muted">MRP check</dt>
          <dd>
            <MrpVerificationPill value={f.mrpVerification} />
          </dd>
          <dt className="text-text-muted">Official MRP</dt>
          <dd>
            <Money value={f.officialMrp} />
            {f.officialMrp && f.referenceMrp && f.officialMrp !== f.referenceMrp ? (
              <span className="ml-1 text-xs text-warning">
                ({f.officialMrp > f.referenceMrp ? "+" : "−"}
                {formatINR(Math.abs(f.officialMrp - f.referenceMrp))} vs PDF)
              </span>
            ) : null}
          </dd>
          <dt className="text-text-muted">Discrepancy</dt>
          <dd className="whitespace-pre-line">{f.discrepancyNotes ?? "—"}</dd>
          <dt className="text-text-muted">Image match</dt>
          <dd>
            <ImageMatchPill value={f.imageMatchStatus} />
          </dd>
        </dl>
        <div className="border-t border-border px-4 py-3">
          <p className="mb-1.5 text-xs font-semibold">As printed in the PDF</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
            <PdfText label="Manufacturer" printed={f.pdfManufacturerText} display={f.manufacturer.name} />
            <PdfText label="Model" printed={f.pdfModelText} display={[f.modelName, f.variant].filter(Boolean).join(" ")} />
            <PdfText label="Years" printed={f.pdfYearText} display={f.yearLabel} />
          </dl>
          <p className="mt-2 text-[11px] text-text-muted">Kept exactly as printed (spelling and spacing untouched). Highlighted values differ from the display text above.</p>
        </div>
      </Panel>

      <Panel
        title="Possible duplicates"
        description="Same manufacturer, model and variant with overlapping years. An open pair blocks publishing. Records are never merged automatically."
        action={openDuplicates ? <Pill tone="orange">{openDuplicates}</Pill> : undefined}
      >
        {duplicates.length === 0 ? (
          <p className="px-4 py-3 text-sm text-text-muted">No possible duplicates.</p>
        ) : (
          <ul className="divide-y divide-border">
            {duplicates.map(({ other: d, reason, reviewed, review }) => (
              <li key={d.id} className="space-y-1 px-4 py-3 text-sm">
                <Link href={`/admin/powertronic/${d.id}`} className="flex items-center gap-1.5 font-medium text-brand hover:underline">
                  <Copy className="size-3.5" /> {d.modelName}
                  {d.variant ? ` (${d.variant})` : ""} · {d.yearLabel}
                </Link>
                <div className="flex flex-wrap items-center gap-1.5">
                  {d.ref && <span className="font-mono text-xs text-text-muted">{d.ref}</span>}
                  <FitmentStatusPill status={d.status} />
                  {!d.isActive && <Pill>Inactive</Pill>}
                  {reviewed && <Pill tone="green">Reviewed, both kept</Pill>}
                </div>
                <p className="text-xs text-text-muted">{reviewed && review?.note ? review.note : reason}</p>
                {isAdmin && <DuplicateReviewButton a={f.id} b={d.id} reviewed={reviewed} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Source references">
        <dl className="space-y-2 px-4 py-3 text-sm">
          <div>
            <dt className="text-xs text-text-muted">Source type</dt>
            <dd>{sourceLabel(f.sourceType)}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">Reference</dt>
            <dd className="whitespace-pre-line">{f.sourceRef ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">URL</dt>
            <dd className="break-all">
              {f.sourceUrl ? (
                <a href={f.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-brand hover:underline">
                  {f.sourceUrl} <ExternalLink className="size-3 shrink-0" />
                </a>
              ) : (
                "—"
              )}
              {f.sourceUrl && (isOfficialSourceUrl(f.sourceUrl) ? <Pill tone="green" className="ml-1">Official site</Pill> : <Pill tone="amber" className="ml-1">Not an official site</Pill>)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">Official sites to check</dt>
            <dd className="flex flex-col gap-0.5">
              {POWERTRONIC.officialSites.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-brand hover:underline">
                  {s.label} <ExternalLink className="size-3" />
                </a>
              ))}
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel title="Record">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
          <dt className="text-text-muted">Ref</dt>
          <dd className="font-mono text-xs">{f.ref ?? "—"}</dd>
          <dt className="text-text-muted">Product</dt>
          <dd>
            <Link href={`/admin/products/${f.product.id}`} className="text-brand hover:underline">
              {f.product.name}
            </Link>
          </dd>
          <dt className="text-text-muted">Verified by</dt>
          <dd>{f.verifiedBy?.name ?? "—"}</dd>
          <dt className="text-text-muted">Created</dt>
          <dd>{formatDateTime(f.createdAt)}</dd>
          <dt className="text-text-muted">Updated</dt>
          <dd>{formatDateTime(f.updatedAt)}</dd>
          <dt className="text-text-muted">Admin-edited</dt>
          <dd>{f.onespotEditedAt ? `${formatDateTime(f.onespotEditedAt)} (imports won't overwrite)` : "Never"}</dd>
          <dt className="text-text-muted">Key</dt>
          <dd className="break-all font-mono text-[11px] text-text-muted">{f.dedupeKey}</dd>
        </dl>
      </Panel>
    </>
  );

  return (
    <>
      <PageHeader
        title={`${f.manufacturer.name} ${f.modelName}`}
        description={[f.variant, f.yearLabel, f.ref].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <FitmentStatusPill status={f.status} />
            <GenerationPill status={f.generationStatus} />
            <ListingStatusPill status={l?.status} />
          </div>
        }
      />
      <PowertronicNav active="detail" />
      <FitmentForm
        key={f.updatedAt.toISOString()}
        id={f.id}
        initial={toFitmentFormInput(f)}
        options={options}
        isAdmin={isAdmin}
        preview={{
          generationStatus: f.generationStatus,
          mrpVerification: f.mrpVerification,
          listing: l ? { status: l.status, isActive: l.isActive, priceApproved: l.priceApproved, price: l.price } : null,
        }}
        side={side}
      />

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <GenerationEditor
          key={`gen-${f.updatedAt.toISOString()}`}
          fitmentId={f.id}
          initial={{
            generationStatus: f.generationStatus,
            sourceUrls: f.generationSourceUrls,
            notes: f.generationNotes ?? "",
            officialProductUrl: f.officialProductUrl ?? "",
            checkedAt: f.generationCheckedAt?.toISOString() ?? null,
          }}
        />
        <ListingPanel
          key={`listing-${l?.price ?? "none"}-${l?.priceApproved ?? ""}-${l?.status ?? ""}`}
          fitmentId={f.id}
          isAdmin={isAdmin}
          listing={
            l
              ? { id: l.id, sku: l.sku, name: l.name, slug: l.slug, status: l.status, price: l.price, priceApproved: l.priceApproved, isActive: l.isActive, publishedAt: l.publishedAt?.toISOString() ?? null }
              : null
          }
          publish={publish}
          priceLog={priceLog.map((p) => ({ id: p.id, field: p.field, oldValue: p.oldValue, newValue: p.newValue, at: p.createdAt.toISOString(), by: p.user?.name ?? null, note: p.note }))}
        />
      </div>

      <div className="mt-5">
        <EvidencePanel
          group="powertronic"
          line="POWERTRONIC"
          fitmentId={f.id}
          proven={provesCompatibility(evidence, "POWERTRONIC")}
          evidence={evidence.map((e) => ({ id: e.id, kind: e.kind, url: e.url, title: e.title, quote: e.quote, generation: e.generation, yearsText: e.yearsText, checkedAt: e.checkedAt.toISOString(), checkedBy: e.checkedBy?.name ?? null }))}
        />
      </div>

      <Panel title="Change history" description="Every edit, verification, price change and import, newest first." className="mt-5">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Field</TableHead>
              <TableHead>From</TableHead>
              <TableHead>To</TableHead>
              <TableHead>By</TableHead>
              <TableHead>Note</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {f.history.length === 0 && <EmptyRow colSpan={6} message="No changes recorded yet." />}
            {f.history.map((h) => (
              <TableRow key={h.id}>
                <TableCell className="whitespace-nowrap text-text-muted">{formatDateTime(h.createdAt)}</TableCell>
                <TableCell className="whitespace-nowrap font-medium">{changeFieldLabel(h.field)}</TableCell>
                <TableCell className="max-w-56 whitespace-normal break-words text-text-muted">{formatChangeValue(h.field, h.oldValue)}</TableCell>
                <TableCell className="max-w-56 whitespace-normal break-words">{formatChangeValue(h.field, h.newValue)}</TableCell>
                <TableCell className="whitespace-nowrap">{h.user?.name ?? (h.batchId ? "Import" : "System")}</TableCell>
                <TableCell className="max-w-64 whitespace-normal break-words text-xs text-text-muted">
                  {h.note ?? ""}
                  {h.batchId && (
                    <Link href={`/admin/powertronic/history?batch=${h.batchId}`} className="ml-1 text-brand hover:underline">
                      batch
                    </Link>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
