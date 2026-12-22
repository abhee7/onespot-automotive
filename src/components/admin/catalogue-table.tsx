"use client";

import Link from "next/link";
import { useState } from "react";
import { CloudUpload, Download, EyeOff, Archive, Eye } from "lucide-react";
import { archiveAction, importAllReadyAction, importSelectedAction, publishAction, unpublishAction, uploadImagesAction } from "@/actions/admin/catalogue";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { approveSourcePriceDef } from "./approve-price-bulk";
import { BulkActions, type BulkActionDef, type BulkOutcome } from "./bulk-actions";
import { runConfirmed } from "./reauth";
import type { SourceKey } from "@/services/admin/catalogue/sources";
import { FlagPills, ProductStatusPill, STICKY_ACTIONS, StagedStatusPill, priceRange } from "./catalogue-ui";
import { EmptyRow, Pill, TableCard, Thumb } from "./common";

export type StagedRow = {
  id: string;
  title: string;
  handle: string;
  vendor: string | null;
  status: string;
  reviewFlags: string[];
  variantCount: number;
  imageCount: number;
  priceMin: number | null;
  priceMax: number | null;
  duplicateOfId: string | null;
  productId: string | null;
  error: string | null;
  thumb: string | null;
  fitment: number;
  product: { name: string; status: string } | null;
};

const fail = (error: string): BulkOutcome => ({ ok: 0, failed: 0, summary: error, error });

export type CatalogueRights = { approve: boolean; import: boolean; publish: boolean };

export function CatalogueTable({ source, rows, cloudinary, readyCount, rights }: { source: SourceKey; rows: StagedRow[]; cloudinary: boolean; readyCount: number; rights: CatalogueRights }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const ids = rows.map((r) => r.id);
  const allOn = ids.length > 0 && ids.every((i) => sel.has(i));
  const chosen = rows.filter((r) => sel.has(r.id));
  const productIds = chosen.flatMap((r) => (r.productId ? [r.productId] : []));

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const lifecycle = (key: "publish" | "unpublish" | "archive"): BulkActionDef => {
    const meta = {
      publish: { label: "Publish", icon: <Eye />, fn: publishAction, body: "Publishes the imported products among your selection. Each one must have an approved price, an uploaded image, a description and a category — products that fail the checklist are skipped and listed.", variant: "brand" as const },
      unpublish: { label: "Unpublish", icon: <EyeOff />, fn: unpublishAction, body: "Moves the imported products among your selection back to Draft. They disappear from the storefront.", variant: "outline" as const },
      archive: { label: "Archive", icon: <Archive />, fn: archiveAction, body: "Archives the imported products among your selection (inactive, removed from the storefront). This can be reversed by publishing again.", variant: "outline" as const },
    }[key];
    return {
      key,
      label: meta.label,
      icon: meta.icon,
      variant: meta.variant,
      disabled: productIds.length === 0,
      disabledReason: "Select rows that have already been imported (they have a linked Onespot product).",
      confirmTitle: `${meta.label} ${productIds.length} product${productIds.length === 1 ? "" : "s"}?`,
      confirmBody: meta.body,
      run: async () => {
        const r = await runConfirmed(async () => await meta.fn(productIds));
        if (!r.ok) return fail(r.error);
        if ("published" in r.data) {
          const d = r.data;
          return {
            ok: d.published,
            failed: d.blocked.length,
            batchId: d.batchId,
            summary: `${d.published} published, ${d.blocked.length} blocked`,
            details: d.blocked.map((b) => `${b.name}: ${b.missing.join("; ")}`),
          };
        }
        return { ok: r.data.count, failed: 0, summary: `${r.data.count} product${r.data.count === 1 ? "" : "s"} updated` };
      },
    };
  };

  const importing: BulkActionDef[] = [
    {
      key: "import-selected",
      label: "Import selected",
      icon: <Download />,
      variant: "brand",
      disabled: sel.size === 0,
      confirmTitle: `Import ${sel.size} staged product${sel.size === 1 ? "" : "s"}?`,
      confirmBody: "Creates DRAFT Onespot products (price 0, not approved, images kept as source references). Nothing is published. Rows that are not importable are skipped and reported.",
      run: async () => importOutcome(await runConfirmed(() => importSelectedAction([...sel]))),
    },
    {
      key: "import-all",
      label: `Import all ready (${readyCount})`,
      icon: <Download />,
      disabled: readyCount === 0,
      disabledReason: "No rows are in the Ready to import state.",
      confirmTitle: `Import all ${readyCount} ready products?`,
      confirmBody: "Imports every staged row currently marked Ready to import as DRAFT products. Nothing is published and no prices are copied.",
      run: async () => importOutcome(await runConfirmed(() => importAllReadyAction(source))),
    },
  ];
  const uploading: BulkActionDef[] = [
    {
      key: "upload-images",
      label: "Upload authorised images",
      icon: <CloudUpload />,
      disabled: !cloudinary,
      disabledReason: "Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET). Images are never hotlinked or stored locally.",
      confirmTitle: productIds.length ? `Upload authorised images for ${productIds.length} product${productIds.length === 1 ? "" : "s"}?` : "Upload all authorised images?",
      confirmBody: "Copies images whose rights are confirmed (Authorized – not uploaded) to Onespot's Cloudinary storage, one at a time. Only images from a source you have authorised are uploaded. With no rows selected this covers every authorised manufacturer, not only the one shown here.",
      run: async () => {
        const r = await runConfirmed(() => uploadImagesAction(productIds.length ? productIds : "all"));
        if (!r.ok) return fail(r.error);
        const d = r.data;
        return {
          ok: d.uploaded,
          failed: d.failed,
          batchId: d.batchId,
          summary: `${d.uploaded} of ${d.attempted} images stored${d.reused ? ` (${d.reused} share a photo that was already stored)` : ""}, ${d.failed} failed${d.pendingPermission ? `, ${d.pendingPermission} skipped because permission is still pending` : ""}`,
        };
      },
    },
  ];
  const actions: BulkActionDef[] = [
    ...(rights.import ? importing : []),
    ...[approveSourcePriceDef(productIds, rights.approve)].filter((a): a is BulkActionDef => a !== null),
    ...(rights.publish ? [lifecycle("publish"), lifecycle("unpublish"), lifecycle("archive")] : []),
    ...(rights.import ? uploading : []),
  ];

  return (
    <div className="space-y-3">
      <BulkActions actions={actions} selected={sel.size} />
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select all on this page"
                  checked={allOn}
                  onCheckedChange={(v) => setSel(v === true ? new Set([...sel, ...ids]) : new Set([...sel].filter((i) => !ids.includes(i))))}
                />
              </TableHead>
              <TableHead className="w-14" />
              <TableHead>Title</TableHead>
              <TableHead className="text-right">Variants</TableHead>
              <TableHead>Source price</TableHead>
              <TableHead>Flags</TableHead>
              <TableHead className="text-right">Fitment</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className={STICKY_ACTIONS}>Onespot product</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow colSpan={9} message="Nothing here. Try another tab, clear the filters, or sync from the extract." />}
            {rows.map((r) => (
              <TableRow key={r.id} data-state={sel.has(r.id) ? "selected" : undefined}>
                <TableCell>
                  <Checkbox aria-label={`Select ${r.title}`} checked={sel.has(r.id)} onCheckedChange={() => toggle(r.id)} />
                </TableCell>
                <TableCell>
                  <Thumb src={r.thumb} alt="" />
                </TableCell>
                <TableCell className="min-w-36 max-w-72 sm:min-w-48">
                  <Link href={`/admin/catalogue/${r.id}`} className="block truncate font-medium hover:text-brand">
                    {r.title}
                  </Link>
                  <span className="block truncate text-xs text-text-muted">
                    {r.handle}
                    {r.vendor ? ` · ${r.vendor}` : ""}
                  </span>
                  {r.error && <span className="block truncate text-xs text-danger">{r.error}</span>}
                </TableCell>
                <TableCell className="text-right">{r.variantCount}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="font-heading">{priceRange(r.priceMin, r.priceMax)}</span>
                  <span className="block text-[11px] text-text-muted">Source price</span>
                </TableCell>
                <TableCell className="max-w-56">
                  <div className="space-y-1">
                    <FlagPills flags={r.reviewFlags} />
                    {r.duplicateOfId && <Pill tone="orange">Duplicate</Pill>}
                  </div>
                </TableCell>
                <TableCell className="text-right text-text-muted">{r.fitment === 1 ? "1 model" : `${r.fitment} models`}</TableCell>
                <TableCell>
                  <StagedStatusPill status={r.status} />
                </TableCell>
                <TableCell className={STICKY_ACTIONS}>
                  {r.productId ? (
                    <div className="space-y-1">
                      <Link href={`/admin/products/${r.productId}`} className="ml-auto block max-w-28 truncate text-sm text-brand hover:underline sm:max-w-44">
                        {r.product?.name ?? "View product"}
                      </Link>
                      {r.product && <ProductStatusPill status={r.product.status} />}
                    </div>
                  ) : (
                    <span className="text-xs text-text-muted">Not imported</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  );
}

function importOutcome(r: Awaited<ReturnType<typeof importSelectedAction>>): BulkOutcome {
  if (!r.ok) return fail(r.error);
  const d = r.data;
  return {
    ok: d.imported,
    failed: d.failed,
    batchId: d.batchId,
    summary: `${d.imported} imported, ${d.skipped} skipped, ${d.failed} failed · ${d.variants} variants, ${d.images} images, ${d.fitment} fitment rows${d.motorcyclesCreatedInactive ? `, ${d.motorcyclesCreatedInactive} motorcycles created inactive` : ""}`,
    details: d.errors.map((e) => `${e.title}: ${e.error}`),
  };
}
