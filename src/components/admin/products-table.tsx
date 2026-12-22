"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, Eye, EyeOff, Pencil } from "lucide-react";
import { archiveAction, publishAction, unpublishAction } from "@/actions/admin/catalogue";
import { deleteProductAction, toggleProductActiveAction } from "@/actions/admin/products";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { discountPercent, formatINR } from "@/lib/format";
import { ActionSwitch } from "./action-switch";
import { approveSourcePriceDef } from "./approve-price-bulk";
import { BulkActions, type BulkActionDef, type BulkOutcome } from "./bulk-actions";
import { ProductStatusPill } from "./catalogue-ui";
import { ActiveBadge, EmptyRow, Pill, StockBadge, TableCard, Thumb } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { runConfirmed } from "./reauth";

export type ProductTableRights = { approve: boolean; publish: boolean; remove: boolean };

export type ProductRow = {
  id: string;
  name: string;
  sku: string;
  brand: string | null;
  category: string;
  fitment: number;
  variants: number;
  price: number;
  compareAtPrice: number | null;
  priceApproved: boolean;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
  status: string;
  source: string | null;
  image: string | null;
  imageAlt: string;
  /** PowerTRONIC or FuelX listing: switching it on or off is confirmed first */
  listing?: "PowerTRONIC" | "FuelX" | null;
};

const err = (error: string): BulkOutcome => ({ ok: 0, failed: 0, summary: error, error });

export function ProductsTable({ rows, rights }: { rows: ProductRow[]; rights: ProductTableRights }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const ids = rows.map((r) => r.id);
  const allOn = ids.length > 0 && ids.every((i) => sel.has(i));
  const chosen = [...sel];
  const n = chosen.length;
  const toggle = (id: string) =>
    setSel((s) => {
      const x = new Set(s);
      if (x.has(id)) x.delete(id);
      else x.add(id);
      return x;
    });

  const simple = (key: string, label: string, icon: React.ReactNode, fn: typeof unpublishAction, body: string): BulkActionDef => ({
    key,
    label,
    icon,
    disabled: n === 0,
    confirmTitle: `${label} ${n} product${n === 1 ? "" : "s"}?`,
    confirmBody: body,
    run: async () => {
      const r = await runConfirmed(() => fn(chosen));
      return r.ok ? { ok: r.data.count, failed: 0, summary: `${r.data.count} product${r.data.count === 1 ? "" : "s"} updated` } : err(r.error);
    },
  });

  const publishing: BulkActionDef[] = [
    {
      key: "publish",
      label: "Publish",
      icon: <Eye />,
      variant: "brand",
      disabled: n === 0,
      confirmTitle: `Publish ${n} product${n === 1 ? "" : "s"}?`,
      confirmBody: "Each product must have an approved price, an uploaded image, a description and a category. Products that fail the checklist are skipped and listed.",
      run: async () => {
        const r = await runConfirmed(() => publishAction(chosen));
        if (!r.ok) return err(r.error);
        return {
          ok: r.data.published,
          failed: r.data.blocked.length,
          batchId: r.data.batchId,
          summary: `${r.data.published} published, ${r.data.blocked.length} blocked`,
          details: r.data.blocked.map((b) => `${b.name}: ${b.missing.join("; ")}`),
        };
      },
    },
    simple("unpublish", "Unpublish", <EyeOff />, unpublishAction, "Moves the selected products back to Draft and removes them from the storefront."),
    simple("archive", "Archive", <Archive />, archiveAction, "Archives the selected products (inactive, removed from the storefront)."),
  ];
  const actions: BulkActionDef[] = [...[approveSourcePriceDef(chosen, rights.approve)].filter((a): a is BulkActionDef => a !== null), ...(rights.publish ? publishing : [])];
  const selectable = actions.length > 0;

  return (
    <div className="space-y-3">
      {selectable && <BulkActions actions={actions} selected={n} />}
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                {selectable && <Checkbox aria-label="Select all on this page" checked={allOn} onCheckedChange={(v) => setSel(v === true ? new Set([...sel, ...ids]) : new Set([...sel].filter((i) => !ids.includes(i))))} />}
              </TableHead>
              <TableHead className="w-14" />
              <TableHead>Product</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Fitment</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Stock</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow colSpan={11} message="No products match these filters." />}
            {rows.map((p) => {
              const disc = discountPercent(p.price, p.compareAtPrice);
              return (
                <TableRow key={p.id} data-state={sel.has(p.id) ? "selected" : undefined}>
                  <TableCell>
                    {selectable && <Checkbox aria-label={`Select ${p.name}`} checked={sel.has(p.id)} onCheckedChange={() => toggle(p.id)} />}
                  </TableCell>
                  <TableCell>
                    <Thumb src={p.image} alt={p.imageAlt} />
                  </TableCell>
                  <TableCell className="max-w-72">
                    <Link href={`/admin/products/${p.id}`} className="block truncate font-medium hover:text-brand">
                      {p.name}
                    </Link>
                    <span className="text-xs text-text-muted">
                      {p.sku}
                      {p.brand ? ` · ${p.brand}` : ""}
                      {p.variants > 0 ? ` · ${p.variants} variants` : ""}
                    </span>
                  </TableCell>
                  <TableCell className="text-text-muted">{p.category}</TableCell>
                  <TableCell>{p.source ? <Pill tone="blue">{p.source}</Pill> : <Pill tone="gray">Manual</Pill>}</TableCell>
                  <TableCell className="text-right text-text-muted">{p.fitment} models</TableCell>
                  <TableCell className="text-right">
                    <span className="font-heading">{p.price > 0 ? formatINR(p.price) : "Not set"}</span>
                    {disc && (
                      <span className="ml-1.5">
                        <Pill tone="green">-{disc}%</Pill>
                      </span>
                    )}
                    <span className="mt-1 block">
                      <Pill tone={p.priceApproved ? "green" : "amber"}>{p.priceApproved ? "Price approved" : "Not approved"}</Pill>
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-heading">{p.stock}</span>
                      <StockBadge stock={p.stock} threshold={p.lowStockThreshold} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <ProductStatusPill status={p.status} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {rights.publish && (
                        <ActionSwitch
                          checked={p.isActive}
                          label={`Toggle ${p.name} active`}
                          action={(next) => toggleProductActiveAction(p.id, next)}
                          onMessage="Product activated"
                          offMessage="Product deactivated"
                          disabled={!!p.listing && !rights.approve}
                          confirm={
                            p.listing
                              ? {
                                  on: { title: `Show this ${p.listing} listing?`, description: `“${p.name}” becomes visible to customers again if it is published.` },
                                  off: { title: `Hide this ${p.listing} listing?`, description: `Customers can no longer see or order “${p.name}” until it is switched on again.` },
                                }
                              : undefined
                          }
                        />
                      )}
                      <ActiveBadge active={p.isActive} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button asChild variant="ghost" size="icon-sm" aria-label={`Edit ${p.name}`}>
                        <Link href={`/admin/products/${p.id}`}>
                          <Pencil />
                        </Link>
                      </Button>
                      {rights.remove && (
                      <ConfirmDelete
                        action={() => deleteProductAction(p.id)}
                        title={`Delete “${p.name}”?`}
                        description="This permanently removes the product, its images, compatibility and reviews from the store. Past orders keep their line items. This cannot be undone."
                        successMessage="Product deleted"
                      />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  );
}
