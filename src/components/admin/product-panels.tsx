"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, CheckCircle2, CloudUpload, ExternalLink, Eye, EyeOff, Loader2, Plus, Save, Trash2, Wand2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { archiveAction, publishAction, setPriceAction, unpublishAction, uploadImagesAction, useSourcePriceAction as applySourcePriceAction } from "@/actions/admin/catalogue";
import { saveVariantsAction } from "@/actions/admin/products";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { BulkActions, type BulkActionDef, type BulkOutcome } from "./bulk-actions";
import { ProductStatusPill } from "./catalogue-ui";
import { ConfirmDialog } from "./confirm-dialog";
import { Field, Section } from "./form-bits";
import { runConfirmed } from "./reauth";

// ───────────────────────────── status + publish
export function PublishPanel({ productId, status, ok, missing, canPublish = true }: { productId: string; status: string; ok: boolean; missing: string[]; canPublish?: boolean }) {
  const err = (error: string): BulkOutcome => ({ ok: 0, failed: 0, summary: error, error });
  const actions: BulkActionDef[] = [
    {
      key: "publish",
      label: "Publish",
      icon: <Eye />,
      variant: "brand",
      disabled: !ok || status === "PUBLISHED",
      disabledReason: status === "PUBLISHED" ? "Already published." : `Cannot publish yet — missing: ${missing.join("; ")}`,
      confirmTitle: "Publish this product?",
      confirmBody: "It becomes visible on the storefront immediately, at the approved Onespot price.",
      run: async () => {
        const r = await runConfirmed(() => publishAction([productId]));
        if (!r.ok) return err(r.error);
        const b = r.data.blocked[0];
        return { ok: r.data.published, failed: r.data.blocked.length, batchId: r.data.batchId, summary: b ? `Blocked: ${b.missing.join("; ")}` : "Published", details: b?.missing };
      },
    },
    {
      key: "unpublish",
      label: "Unpublish",
      icon: <EyeOff />,
      disabled: status !== "PUBLISHED",
      disabledReason: "Only published products can be unpublished.",
      confirmTitle: "Unpublish this product?",
      confirmBody: "It returns to Draft and disappears from the storefront.",
      run: async () => {
        const r = await runConfirmed(() => unpublishAction([productId]));
        return r.ok ? { ok: r.data.count, failed: 0, summary: "Moved back to Draft" } : err(r.error);
      },
    },
    {
      key: "archive",
      label: "Archive",
      icon: <Archive />,
      disabled: status === "ARCHIVED",
      disabledReason: "Already archived.",
      confirmTitle: "Archive this product?",
      confirmBody: "It becomes inactive and is removed from the storefront. You can publish it again later if it passes the checklist.",
      run: async () => {
        const r = await runConfirmed(() => archiveAction([productId]));
        return r.ok ? { ok: r.data.count, failed: 0, summary: "Archived" } : err(r.error);
      },
    },
  ];
  return (
    <Section title="Status & publishing">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm">
            Current status: <ProductStatusPill status={status} />
          </p>
          <ul className="space-y-1 text-sm" aria-label="Publish checklist">
            {ok ? (
              <li className="flex items-center gap-2 text-success">
                <CheckCircle2 className="size-4" /> Ready to publish — price approved, image uploaded, description and category set.
              </li>
            ) : (
              missing.map((m) => (
                <li key={m} className="flex items-center gap-2 text-text-muted">
                  <XCircle className="size-4 shrink-0 text-warning" /> {m}
                </li>
              ))
            )}
          </ul>
          <p className="text-xs text-text-muted">The checklist reads the saved product — save your edits first.</p>
        </div>
        {canPublish ? <BulkActions actions={actions} selected={0} noSelectionHint="" /> : <p className="max-w-56 text-xs text-text-muted">Your role cannot publish, unpublish or archive this product.</p>}
      </div>
    </Section>
  );
}

// ───────────────────────────── pricing
const toNum = (s: string): number | null => (s.trim() === "" ? null : Number(s));
const str = (n: number | null | undefined) => (n == null ? "" : String(n));

export function PricingPanel(p: {
  productId: string;
  price: number;
  compareAtPrice: number | null;
  purchaseCost: number | null;
  gstRatePercent: number | null;
  priceApproved: boolean;
  hasVariants: boolean;
  source: { url: string; name: string; price: number | null; compareAtPrice: number | null } | null;
  /** may change prices here (PowerTRONIC and FuelX listings: approvers only) */
  canPrice?: boolean;
  /** may switch "Price approved" */
  canApprove?: boolean;
  /** purchase cost is shown only to approvers */
  showCost?: boolean;
}) {
  const canPrice = p.canPrice ?? true;
  const canApprove = (p.canApprove ?? true) && canPrice;
  const showCost = p.showCost ?? true;
  const [ask, setAsk] = useState<"approve" | "seed" | null>(null);
  const router = useRouter();
  const [price, setPrice] = useState(str(p.price));
  const [mrp, setMrp] = useState(str(p.compareAtPrice));
  const [cost, setCost] = useState(str(p.purchaseCost));
  const [gst, setGst] = useState(str(p.gstRatePercent));
  const [approved, setApproved] = useState(p.priceApproved);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // adopt server values after a refresh (e.g. "use source price")
  const sig = [p.price, p.compareAtPrice, p.purchaseCost, p.gstRatePercent, p.priceApproved].join("|");
  const [prevSig, setPrevSig] = useState(sig);
  if (prevSig !== sig) {
    setPrevSig(sig);
    setPrice(str(p.price));
    setMrp(str(p.compareAtPrice));
    setCost(str(p.purchaseCost));
    setGst(str(p.gstRatePercent));
    setApproved(p.priceApproved);
  }

  async function save() {
    setAsk(null);
    setSaving(true);
    try {
      const r = await runConfirmed(() =>
        setPriceAction({
          productId: p.productId,
          ...(p.hasVariants ? {} : { price: Number(price || 0) }),
          compareAtPrice: toNum(mrp),
          ...(showCost ? { purchaseCost: toNum(cost) } : {}),
          gstRatePercent: toNum(gst),
          priceApproved: approved,
        }),
      );
      if (r.ok && r.data.approvalRemoved) toast.warning(`Pricing saved. The price now needs approval by an admin before the shop shows it.`);
      else if (r.ok) toast.success(r.data.changes ? `Pricing saved (${r.data.changes} change${r.data.changes === 1 ? "" : "s"} logged)` : "No pricing changes");
      else toast.error(r.error);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function seed() {
    setAsk(null);
    setSeeding(true);
    try {
      const r = await runConfirmed(() => applySourcePriceAction(p.productId));
      if (r.ok) toast.success("Source price copied as a starting point — review it, then approve");
      else toast.error(r.error);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <Section title="Pricing (₹)" description="Onespot prices only. Every change is logged in the price history.">
      <Field label="Onespot selling price" htmlFor="pp-price" hint={p.hasVariants ? "Mirrors the lowest active variant price — edit variant prices below." : undefined}>
        <Input id="pp-price" type="number" min={0} inputMode="numeric" value={price} disabled={p.hasVariants || !canPrice} onChange={(e) => setPrice(e.target.value)} />
      </Field>
      <Field label="MRP (compare-at)" htmlFor="pp-mrp" hint="Must be higher than the selling price; leave empty for none.">
        <Input id="pp-mrp" type="number" min={0} inputMode="numeric" value={mrp} disabled={!canPrice} onChange={(e) => setMrp(e.target.value)} />
      </Field>
      {showCost && (
        <Field label="Purchase cost (only if supplied by the supplier)" htmlFor="pp-cost">
          <Input id="pp-cost" type="number" min={0} inputMode="numeric" value={cost} disabled={!canPrice} onChange={(e) => setCost(e.target.value)} />
        </Field>
      )}
      <Field label="GST % (only if verified)" htmlFor="pp-gst">
        <Input id="pp-gst" type="number" min={0} max={100} inputMode="numeric" value={gst} disabled={!canPrice} onChange={(e) => setGst(e.target.value)} />
      </Field>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          Price approved <span className="block text-xs text-text-muted">Required before publishing</span>
        </span>
        <Switch checked={approved} onCheckedChange={setApproved} disabled={!canApprove} aria-label="Price approved" />
      </label>
      {canPrice ? (
        <Button type="button" variant="brand" size="sm" className="w-full" onClick={() => (approved && !p.priceApproved ? setAsk("approve") : void save())} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Save pricing
        </Button>
      ) : (
        <p className="text-xs text-text-muted">Your role cannot change prices here.</p>
      )}
      <ConfirmDialog
        open={ask === "approve"}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Approve this price?"
        description={`Customers will pay ${p.hasVariants ? "the variant prices" : price ? `₹${Number(price).toLocaleString("en-IN")}` : "this price"}${mrp ? ` (MRP ₹${Number(mrp).toLocaleString("en-IN")})` : ""} as soon as the product is published.`}
        confirmLabel="Approve and save"
        busy={saving}
        onConfirm={() => void save()}
      />
      <ConfirmDialog
        open={ask === "seed"}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Use the source price?"
        description="The supplier's prices replace the Onespot selling price and MRP, and price approval is switched off. The change is logged in the price history."
        confirmLabel="Use source price"
        busy={seeding}
        onConfirm={() => void seed()}
      />

      {p.source && (
        <div className="space-y-2 rounded-sm border border-line bg-surface-2/40 p-3 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-text-muted">Source price (read-only)</p>
          <p>
            <span className="font-heading text-lg">{p.source.price != null ? `₹${p.source.price.toLocaleString("en-IN")}` : "—"}</span>
            {p.source.compareAtPrice != null && <span className="ml-2 text-xs text-text-muted line-through">₹{p.source.compareAtPrice.toLocaleString("en-IN")}</span>}
            <span className="ml-2 text-xs text-text-muted">at {p.source.name}</span>
          </p>
          <a href={p.source.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-brand hover:underline">
            View at source <ExternalLink className="size-3" />
          </a>
          <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setAsk("seed")} disabled={seeding || !canPrice}>
            {seeding ? <Loader2 className="animate-spin" /> : <Wand2 />} Use source price as starting point
          </Button>
          <p className="text-[11px] text-text-muted">Copies source prices into the Onespot fields and leaves approval off.</p>
        </div>
      )}
    </Section>
  );
}

// ───────────────────────────── variants
export type VariantRow = {
  id?: string;
  key: string;
  title: string;
  options: Record<string, string>;
  optionsText: string;
  sku: string;
  price: string;
  mrp: string;
  stock: string;
  /** the stock this row was loaded with (existing variants) */
  openedStock?: number;
  isActive: boolean;
  sourcePrice: number | null;
  isSource: boolean;
};

const optsToText = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(", ");
function textToOpts(t: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of t.split(",")) {
    const i = part.indexOf(":");
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

export function VariantsEditor({
  productId,
  variants,
  rights = { edit: true, price: true, stock: true },
}: {
  productId: string;
  /** edit: titles, SKUs, options, active and adding/removing; price: variant prices; stock: variant stock */
  rights?: { edit: boolean; price: boolean; stock: boolean };
  variants: { id: string; title: string; options: Record<string, string>; sku: string; price: number; compareAtPrice: number | null; stock: number; isActive: boolean; sourcePrice: number | null; isSource: boolean }[];
}) {
  const router = useRouter();
  const toRows = (): VariantRow[] =>
    variants.map((v) => ({ id: v.id, key: v.id, title: v.title, options: v.options, optionsText: optsToText(v.options), sku: v.sku, price: str(v.price), mrp: str(v.compareAtPrice), stock: String(v.stock), openedStock: v.stock, isActive: v.isActive, sourcePrice: v.sourcePrice, isSource: v.isSource }));
  const [rows, setRows] = useState<VariantRow[]>(toRows);
  const sig = JSON.stringify(variants);
  const [prevSig, setPrevSig] = useState(sig);
  if (prevSig !== sig) {
    setPrevSig(sig);
    setRows(toRows());
  }
  const [saving, setSaving] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState<string[] | null>(null);
  const patch = (key: string, p: Partial<VariantRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const canSave = rights.edit || rights.price || rights.stock;

  function requestSave() {
    const removed = variants.filter((v) => !rows.some((r) => r.id === v.id)).map((v) => v.title || v.sku || "Untitled variant");
    if (removed.length) setConfirmRemoval(removed);
    else void save();
  }

  async function save() {
    setConfirmRemoval(null);
    setSaving(true);
    try {
      const r = await runConfirmed(() => saveVariantsAction({
        productId,
        variants: rows.map((v) => ({
          id: v.id,
          title: v.title,
          sku: v.sku,
          options: v.isSource ? v.options : textToOpts(v.optionsText),
          stock: Number(v.stock || 0),
          openedStock: v.openedStock,
          isActive: v.isActive,
        })),
      }));
      if (!r.ok) {
        toast.error(r.error);
        // the admin has now been told the current stock, so the next save is compared with that
        const now = r.stockNow;
        if (now) setRows((rs) => rs.map((v) => (v.id && now[v.id] !== undefined ? { ...v, openedStock: now[v.id] } : v)));
        return;
      }
      let msg = "Variants saved";
      if (rows.length > 0 && rights.price) {
        const pr = await runConfirmed(() =>
          setPriceAction({
            productId,
            variants: rows.map((v, i) => ({ id: r.data.ids[i], price: Number(v.price || 0), compareAtPrice: toNum(v.mrp) })),
          }),
        );
        if (!pr.ok) {
          toast.error(`Variants saved, but prices were not: ${pr.error}`);
          router.refresh();
          return;
        }
        if (pr.data.changes) msg += ` · ${pr.data.changes} price change${pr.data.changes === 1 ? "" : "s"} logged`;
        if (pr.data.approvalRemoved) msg += " · The price now needs approval by an admin before the shop shows it.";
      }
      toast.success(msg);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section title={`Variants (${rows.length})`} description="Each variant has its own Onespot price and stock. The source price is shown for reference only.">
      {rows.length === 0 ? (
        <p className="rounded-sm border border-dashed border-line py-6 text-center text-sm text-text-muted">No variants — this product is sold at the product level. Add variants for finishes, colours or fitment options.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-44">Title</TableHead>
                <TableHead className="min-w-40">Options</TableHead>
                <TableHead className="min-w-32">SKU</TableHead>
                <TableHead className="min-w-24">Price ₹</TableHead>
                <TableHead className="min-w-24">MRP ₹</TableHead>
                <TableHead className="min-w-20">Stock</TableHead>
                <TableHead>Active</TableHead>
                <TableHead className="text-right">Source price</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((v) => (
                <TableRow key={v.key} className={cn(!v.isActive && "opacity-60")}>
                  <TableCell>
                    <Input value={v.title} aria-label="Variant title" disabled={!rights.edit} onChange={(e) => patch(v.key, { title: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    {v.isSource ? (
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(v.options).map(([k, val]) => (
                          <span key={k} className="rounded-sm border border-line bg-surface-2 px-1.5 py-0.5 text-[11px]">
                            {k}: {val}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <Input value={v.optionsText} placeholder="Color: Black, Size: M" aria-label="Variant options" disabled={!rights.edit} onChange={(e) => patch(v.key, { optionsText: e.target.value })} />
                    )}
                  </TableCell>
                  <TableCell>
                    <Input value={v.sku} aria-label="Variant SKU" disabled={!rights.edit} onChange={(e) => patch(v.key, { sku: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    <Input type="number" min={0} value={v.price} aria-label="Variant price" disabled={!rights.price} onChange={(e) => patch(v.key, { price: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    <Input type="number" min={0} value={v.mrp} aria-label="Variant MRP" disabled={!rights.price} onChange={(e) => patch(v.key, { mrp: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    <Input type="number" min={0} value={v.stock} aria-label="Variant stock" disabled={!rights.stock} onChange={(e) => patch(v.key, { stock: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    <Switch size="sm" checked={v.isActive} aria-label="Variant active" disabled={!rights.edit} onCheckedChange={(c) => patch(v.key, { isActive: c })} />
                  </TableCell>
                  <TableCell className="text-right text-text-muted">{v.sourcePrice != null ? `₹${v.sourcePrice.toLocaleString("en-IN")}` : "—"}</TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove variant"
                      disabled={v.isSource || !rights.edit}
                      title={v.isSource ? "Imported variants can't be removed — set them inactive" : "Remove variant"}
                      className="hover:text-danger"
                      onClick={() => setRows((rs) => rs.filter((r) => r.key !== v.key))}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!rights.edit}
          onClick={() => setRows((rs) => [...rs, { key: `new-${Date.now()}-${rs.length}`, title: "", options: {}, optionsText: "", sku: "", price: "", mrp: "", stock: "0", isActive: true, sourcePrice: null, isSource: false }])}
        >
          <Plus /> Add variant
        </Button>
        <Button type="button" variant="brand" size="sm" onClick={requestSave} disabled={saving || !canSave}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Save variants
        </Button>
      </div>
      <ConfirmDialog
        open={!!confirmRemoval}
        onOpenChange={(o) => !o && setConfirmRemoval(null)}
        title={`Remove ${confirmRemoval?.length === 1 ? "this variant" : `${confirmRemoval?.length} variants`}?`}
        description={`Saving deletes: ${confirmRemoval?.join(", ")}. Customers can no longer choose ${confirmRemoval?.length === 1 ? "it" : "them"}; past orders keep their lines. To keep a variant, cancel and set it inactive instead.`}
        confirmLabel="Remove and save"
        danger
        busy={saving}
        onConfirm={() => void save()}
      />
    </Section>
  );
}

// ───────────────────────────── image upload
export function UploadImagesButton({ productId, authorized, cloudinary }: { productId: string; authorized: number; cloudinary: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const off = !cloudinary || authorized === 0;
  async function run() {
    setBusy(true);
    try {
      const r = await runConfirmed(() => uploadImagesAction([productId]));
      if (r.ok) {
        if (r.data.failed > 0) toast.warning(`${r.data.uploaded} uploaded, ${r.data.failed} failed — see the activity log`);
        else toast.success(`${r.data.uploaded} image${r.data.uploaded === 1 ? "" : "s"} uploaded`);
      } else toast.error(r.error);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const btn = (
    <Button type="button" variant="outline" size="sm" disabled={off || busy} onClick={run}>
      {busy ? <Loader2 className="animate-spin" /> : <CloudUpload />} Upload authorised images to Cloudinary{authorized ? ` (${authorized})` : ""}
    </Button>
  );
  return off ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-block">
          {btn}
        </span>
      </TooltipTrigger>
      <TooltipContent>{!cloudinary ? "Cloudinary is not configured on this server." : "No images are in the “Authorized – not uploaded” state. Authorise the source first."}</TooltipContent>
    </Tooltip>
  ) : (
    btn
  );
}
