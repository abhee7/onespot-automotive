import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, ExternalLink } from "lucide-react";
import { EmptyRow, PageHeader, Pill } from "@/components/admin/common";
import { EvidencePanel } from "@/components/admin/fuelx/evidence-panel";
import { FuelxForm } from "@/components/admin/fuelx/fuelx-form";
import { ArchiveButton, DuplicateReviewButton, StatusPanel } from "@/components/admin/fuelx/record-actions";
import { FuelxCrumb, ImageStatePill, LinePill } from "@/components/admin/fuelx/ui";
import { ListingPanel } from "@/components/admin/powertronic/record-panels";
import { FitmentStatusPill, ListingStatusPill, Money, Panel, changeFieldLabel, formatChangeValue, sourceLabel } from "@/components/admin/powertronic/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { LINES } from "@/lib/ecu/families";
import { formatDateTime } from "@/lib/format";
import { getFuelxDetail, imageState, listAllManufacturers } from "@/services/admin/fuelx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FuelX record" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

const External = ({ href }: { href: string }) => (
  <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 break-all text-brand hover:underline">
    {href} <ExternalLink className="size-3 shrink-0" />
  </a>
);

export default async function FuelxDetailPage({ params }: PageProps<"/admin/fuelx/[id]">) {
  const user = await requirePermission("catalogue.view");
  const { id } = await params;
  const [detail, manufacturers] = await Promise.all([getFuelxDetail(db, id), listAllManufacturers(db)]);
  if (!detail) notFound();
  const { fitment: f, evidence, proven, publish, duplicates, priceLog } = detail;
  const isAdmin = can(user.role, "catalogue.approve");
  const l = f.listingProduct;
  const version = f.updatedAt.toISOString();

  return (
    <>
      <PageHeader
        title={`${f.manufacturer.name} ${f.modelName}`}
        description={[LINES[f.productLine].name, f.variant, f.yearLabel, f.ref].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <LinePill line={f.productLine} />
            <FitmentStatusPill status={f.status} />
            <ListingStatusPill status={l?.status} />
            {!f.isActive && <Pill>Hidden</Pill>}
            {isAdmin && <ArchiveButton id={f.id} isActive={f.isActive} hasListing={!!l} />}
          </div>
        }
      />
      <FuelxCrumb />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <div className="min-w-0 space-y-5">
          <FuelxForm
            key={version}
            id={f.id}
            manufacturers={manufacturers}
            lockBike={!isAdmin && f.status === "OFFICIALLY_VERIFIED"}
            initial={{ line: f.productLine, manufacturerId: f.manufacturerId, newManufacturer: "", modelName: f.modelName, variant: f.variant ?? "", yearLabel: f.yearLabel, adminNotes: f.adminNotes ?? "", changeNote: "", evidence: null }}
          />
          <EvidencePanel
            group="fuelx"
            line={f.productLine}
            fitmentId={f.id}
            proven={proven}
            evidence={evidence.map((e) => ({ id: e.id, kind: e.kind, url: e.url, title: e.title, quote: e.quote, generation: null, yearsText: e.yearsText, checkedAt: e.checkedAt.toISOString(), checkedBy: e.checkedBy?.name ?? null }))}
          />
          <ListingPanel
            key={`listing-${l?.price ?? "none"}-${l?.priceApproved ?? ""}-${l?.status ?? ""}`}
            family="fuelx"
            fitmentId={f.id}
            isAdmin={isAdmin}
            listing={l ? { id: l.id, sku: l.sku, name: l.name, slug: l.slug, status: l.status, price: l.price, priceApproved: l.priceApproved, isActive: l.isActive, publishedAt: l.publishedAt?.toISOString() ?? null } : null}
            publish={publish}
            priceLog={priceLog.map((p) => ({ id: p.id, field: p.field, oldValue: p.oldValue, newValue: p.newValue, at: p.createdAt.toISOString(), by: p.user?.name ?? null, note: p.note }))}
          />
        </div>

        <div className="min-w-0 space-y-5">
          <StatusPanel key={`status-${f.status}-${proven}`} id={f.id} status={f.status} isAdmin={isAdmin} proven={proven} />

          <Panel title="Official store" description="What Race Dynamics shows on its own store. This is not the Onespot price.">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
              <Row label="Official store price">
                <Money value={f.officialMrp} empty="Not listed" />
              </Row>
              <Row label="Product page">{f.officialProductUrl ? <External href={f.officialProductUrl} /> : "None recorded"}</Row>
              <Row label="Photo">
                <ImageStatePill state={imageState(l?.images)} />{" "}
                <Link href="/admin/fuelx/images" className="text-xs text-brand hover:underline">
                  Photo permission
                </Link>
              </Row>
            </dl>
          </Panel>

          <Panel title="Possible duplicates" description="Same product, manufacturer, model and configuration with overlapping years. An open pair blocks publishing. Records are never merged automatically.">
            {duplicates.length === 0 ? (
              <p className="px-4 py-3 text-sm text-text-muted">No possible duplicates.</p>
            ) : (
              <ul className="divide-y divide-border">
                {duplicates.map(({ other, reason, reviewed, review }) => (
                  <li key={other.id} className="space-y-1 px-4 py-3 text-sm">
                    <Link href={`/admin/fuelx/${other.id}`} className="flex items-center gap-1.5 font-medium text-brand hover:underline">
                      <Copy className="size-3.5 shrink-0" /> {other.modelName}
                      {other.variant ? ` (${other.variant})` : ""} · {other.yearLabel}
                    </Link>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs text-text-muted">{other.ref}</span>
                      <FitmentStatusPill status={other.status} />
                      {reviewed && <Pill tone="green">Reviewed, both kept</Pill>}
                    </div>
                    <p className="text-xs text-text-muted">{reviewed && review?.note ? review.note : reason}</p>
                    {isAdmin && <DuplicateReviewButton a={f.id} b={other.id} reviewed={reviewed} />}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Record">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
              <Row label="Ref">
                <span className="font-mono text-xs">{f.ref ?? "—"}</span>
              </Row>
              <Row label="Source">{sourceLabel(f.sourceType)}</Row>
              <Row label="Reference">{f.sourceRef ?? "—"}</Row>
              <Row label="Address">{f.sourceUrl ? <External href={f.sourceUrl} /> : "—"}</Row>
              <Row label="Last verified">{f.lastVerifiedAt ? `${formatDateTime(f.lastVerifiedAt)}${f.verifiedBy ? ` by ${f.verifiedBy.name}` : ""}` : "Never"}</Row>
              <Row label="Shop by Bike">{f.motorcycle?.model ?? "Not linked"}</Row>
              <Row label="Manufacturer">{f.manufacturer.isActive ? "Active" : "Inactive (not in Shop by Bike)"}</Row>
              <Row label="Edited in admin">{f.onespotEditedAt ? `${formatDateTime(f.onespotEditedAt)} (imports do not overwrite it)` : "Never"}</Row>
            </dl>
          </Panel>
        </div>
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
                <TableCell className="whitespace-nowrap font-medium">{changeFieldLabel(h.field, "fuelx")}</TableCell>
                <TableCell className="max-w-56 whitespace-normal break-words text-text-muted">{formatChangeValue(h.field, h.oldValue)}</TableCell>
                <TableCell className="max-w-56 whitespace-normal break-words">{formatChangeValue(h.field, h.newValue)}</TableCell>
                <TableCell className="whitespace-nowrap">{h.user?.name ?? (h.batchId ? "Import" : "System")}</TableCell>
                <TableCell className="max-w-64 whitespace-normal break-words text-xs text-text-muted">
                  {h.note ?? ""}
                  {h.batchId && (
                    <Link href={`/admin/fuelx/history?batch=${h.batchId}`} className="ml-1 text-brand hover:underline">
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
