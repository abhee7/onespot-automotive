"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, BadgeCheck, BadgeIndianRupee, CircleSlash, Copy, Eye, Globe, GlobeLock, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { bulkFuelxAction } from "@/actions/admin/fuelx";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { ProductLine } from "@/lib/ecu/families";
import { FITMENT_STATUSES, FITMENT_STATUS_LABEL, type FitmentStatusValue } from "@/lib/powertronic/constants";
import type { FuelxBulkResult } from "@/services/admin/fuelx";
import { FUELX_BULK_MAX, type FuelxBulkInput, type FuelxFilters } from "@/validations/fuelx";
import { STICKY_ACTIONS } from "../catalogue-ui";
import { EmptyRow, Pill, TableCard } from "../common";
import { Field } from "../form-bits";
import { FormDialog } from "../form-dialog";
import { FitmentStatusPill, ListingStatusPill, Money } from "../powertronic/ui";
import { EvidencePill, ImageStatePill, LinePill, type IMAGE_STATE_LABEL } from "./ui";
import { runConfirmed } from "../reauth";

export type FuelxRow = {
  id: string;
  ref: string | null;
  line: ProductLine;
  manufacturer: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  officialPrice: number | null;
  status: string;
  evidence: string[];
  image: keyof typeof IMAGE_STATE_LABEL;
  listing: { id: string; sku: string; status: string; price: number; priceApproved: boolean } | null;
  duplicate: boolean;
  isActive: boolean;
};

const KINDS = {
  status: { label: "Set status", icon: <ListChecks />, body: "“Officially verified” is set only on records whose evidence supports it. The others are skipped and listed." },
  price: { label: "Set price", icon: <BadgeIndianRupee />, body: "Sets the Onespot selling price of each listing. A changed price loses its approval unless you approve it here. Leave it empty to clear the price. Records without a listing are skipped." },
  approve: { label: "Approve price", icon: <BadgeCheck />, body: "Listings without a price are skipped and listed." },
  unapprove: { label: "Unapprove price", icon: <CircleSlash />, body: "Published listings go back to draft, because they no longer pass the publish rules." },
  publish: { label: "Publish", icon: <Globe />, body: "Each listing is checked against the publish rules. Listings that fail are skipped and listed with the reasons." },
  unpublish: { label: "Unpublish", icon: <GlobeLock />, body: "The listings go back to draft and disappear from the store. Nothing is deleted." },
  archive: { label: "Archive", icon: <Archive />, body: "Customers no longer see these records, and their listings are taken off sale. Nothing is deleted." },
  show: { label: "Show to customers", icon: <Eye />, body: "The records appear in the FuelX list according to their status. Archived listings become drafts; nothing is published." },
} as const;
type Kind = keyof typeof KINDS;

export function FuelxTable({ rows, isAdmin, filters, total }: { rows: FuelxRow[]; isAdmin: boolean; filters: FuelxFilters; total: number }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  /** every record matching the filter, not only the rows on this page */
  const [all, setAll] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [status, setStatus] = useState<FitmentStatusValue>("NEEDS_VERIFICATION");
  const [price, setPrice] = useState("");
  const [approve, setApprove] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState<{ title: string; result: FuelxBulkResult } | null>(null);

  const ids = rows.map((r) => r.id);
  const pageOn = ids.length > 0 && ids.every((i) => sel.has(i));
  const n = all ? total : sel.size;
  const count = `${n} record${n === 1 ? "" : "s"}`;

  const toggle = (id: string) => {
    setAll(false);
    setSel((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const clear = () => {
    setSel(new Set());
    setAll(false);
  };
  const open = (k: Kind) => {
    setPrice("");
    setApprove(false);
    setConfirmAll(false);
    setNote("");
    setError(null);
    setKind(k);
  };

  function op(k: Kind): FuelxBulkInput["op"] | string {
    switch (k) {
      case "status":
        return { kind: "status", status };
      case "price": {
        const num = price.trim() === "" ? null : Number(price);
        if (num !== null && (!Number.isInteger(num) || num < 1)) return "Enter a whole number of rupees (at least ₹1), or leave it empty to clear the price.";
        return { kind: "price", price: num, approve: num !== null && approve };
      }
      case "approve":
      case "unapprove":
        return { kind: "approve", approved: k === "approve" };
      case "publish":
      case "unpublish":
        return { kind: "publish", publish: k === "publish" };
      default:
        return { kind: "archive", archived: k === "archive" };
    }
  }

  async function submit() {
    if (!kind) return;
    if (all && !confirmAll) return setError(`Tick the box to confirm the change to all ${total} matching records.`);
    const o = op(kind);
    if (typeof o === "string") return setError(o);
    setRunning(true);
    setError(null);
    try {
      const r = await runConfirmed(() => bulkFuelxAction({ ...(all ? { match: { filters, expected: total } } : { ids: [...sel] }), op: o, note: note.trim() }));
      if (!r.ok) {
        setError(Object.values(r.fieldErrors ?? {}).flat().find(Boolean) ?? r.error);
        return;
      }
      const title = KINDS[kind].label;
      setOutcome({ title, result: r.data });
      const msg = `${title}: ${r.data.updated} updated, ${r.data.unchanged} unchanged, ${r.data.skipped.length} skipped`;
      if (r.data.skipped.length || r.data.autoUnpublished.length) toast.warning(msg);
      else toast.success(msg);
      setKind(null);
      clear();
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-3">
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <Button key={k} type="button" size="sm" variant="outline" disabled={n === 0 || n > FUELX_BULK_MAX} onClick={() => open(k)}>
              {KINDS[k].icon} {KINDS[k].label}
            </Button>
          ))}
          <span className="text-xs text-text-muted">{n ? `${n} selected${all ? " (all matching the filter)" : ""}` : "Select rows to enable bulk actions"}</span>
          {n > 0 && (
            <Button type="button" size="sm" variant="ghost" onClick={clear}>
              Clear selection
            </Button>
          )}
        </div>
      )}
      {isAdmin && pageOn && total > rows.length && (
        <p role="status" className="rounded-lg border border-brand/30 bg-brand-soft/40 px-3 py-2 text-sm">
          {all ? `All ${total} records matching the filter are selected. ` : `All ${rows.length} records on this page are selected. `}
          <button type="button" className="font-medium text-brand hover:underline" onClick={() => setAll(!all)}>
            {all ? `Select only the ${rows.length} on this page` : `Select all ${total} records matching the filter`}
          </button>
        </p>
      )}
      {outcome && (
        <div className="space-y-1 rounded-lg border border-line bg-surface-2/40 p-3 text-sm" aria-live="polite">
          <p className="font-medium">
            {outcome.title}: {outcome.result.updated} updated · {outcome.result.unchanged} unchanged · {outcome.result.skipped.length} skipped
          </p>
          <ul className="max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-text-muted">
            {outcome.result.skipped.map((s) => (
              <li key={s.id}>
                <Link href={`/admin/fuelx/${s.id}`} className="hover:text-brand">
                  {s.label}
                </Link>
                : {s.reason}
              </li>
            ))}
            {outcome.result.autoUnpublished.map((s) => (
              <li key={`auto-${s.id}`} className="text-warning">
                {s.label} moved back to draft: {s.reason}
              </li>
            ))}
          </ul>
          <button type="button" className="text-xs text-brand hover:underline" onClick={() => setOutcome(null)}>
            Dismiss
          </button>
        </div>
      )}

      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              {isAdmin && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all on this page"
                    checked={pageOn}
                    onCheckedChange={(v) => {
                      setAll(false);
                      setSel(v === true ? new Set(ids) : new Set());
                    }}
                  />
                </TableHead>
              )}
              <TableHead>Motorcycle</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Years</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Evidence</TableHead>
              <TableHead className="text-right">Official store price</TableHead>
              <TableHead className="text-right">Onespot price</TableHead>
              <TableHead>Photo</TableHead>
              <TableHead>Listing</TableHead>
              <TableHead className={STICKY_ACTIONS}>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow colSpan={isAdmin ? 11 : 10} message="No FuelX records match. Clear the filters, or import the Race Dynamics catalogue under Catalogue import." />}
            {rows.map((r) => (
              <TableRow key={r.id} data-state={all || sel.has(r.id) ? "selected" : undefined}>
                {isAdmin && (
                  <TableCell>
                    <Checkbox aria-label={`Select ${r.manufacturer} ${r.modelName} ${r.yearLabel}`} checked={all || sel.has(r.id)} onCheckedChange={() => toggle(r.id)} />
                  </TableCell>
                )}
                <TableCell className="min-w-36 max-w-72 whitespace-normal sm:min-w-48">
                  <Link href={`/admin/fuelx/${r.id}`} className="block font-medium hover:text-brand">
                    {r.manufacturer} {r.modelName}
                  </Link>
                  {r.variant && <span className="block text-xs text-text-muted">{r.variant}</span>}
                  <span className="block font-mono text-[11px] text-text-muted">{r.ref}</span>
                  {(!r.isActive || r.duplicate) && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {!r.isActive && <Pill>Hidden</Pill>}
                      {r.duplicate && (
                        <Pill tone="orange">
                          <Copy className="size-3" /> Possible duplicate
                        </Pill>
                      )}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <LinePill line={r.line} />
                </TableCell>
                <TableCell className="whitespace-nowrap">{r.yearLabel}</TableCell>
                <TableCell>
                  <FitmentStatusPill status={r.status} />
                </TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1">{r.evidence.length ? r.evidence.map((k) => <EvidencePill key={k} kind={k} short />) : <span className="text-xs text-text-muted">None</span>}</span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Money value={r.officialPrice} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Money value={r.listing?.price} empty="Not set" />
                  {!!r.listing?.price && <span className={`block text-[11px] ${r.listing.priceApproved ? "text-success" : "text-warning"}`}>{r.listing.priceApproved ? "Approved" : "Awaiting approval"}</span>}
                </TableCell>
                <TableCell>
                  <ImageStatePill state={r.image} />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <ListingStatusPill status={r.listing?.status} />
                  {r.listing && <span className="mt-0.5 block font-mono text-[11px] text-text-muted">{r.listing.sku}</span>}
                </TableCell>
                <TableCell className={STICKY_ACTIONS}>
                  <span className="flex flex-col items-end gap-1 text-xs">
                    <Link href={`/admin/fuelx/${r.id}`} className="font-medium text-brand hover:underline">
                      Open
                    </Link>
                    {r.listing && (
                      <Link href={`/admin/products/${r.listing.id}`} className="text-text-muted hover:text-brand">
                        Product
                      </Link>
                    )}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      <FormDialog
        open={kind !== null}
        onOpenChange={(o) => !o && !running && setKind(null)}
        title={kind ? `${KINDS[kind].label}: ${count}` : ""}
        description={kind ? KINDS[kind].body : undefined}
        submitting={running}
        submitLabel={`Apply to ${count}`}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {kind === "status" && (
          <Field label="New status" required>
            <Select value={status} onValueChange={(v) => setStatus(v as FitmentStatusValue)}>
              <SelectTrigger className="w-full" aria-label="New status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FITMENT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {FITMENT_STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {kind === "price" && (
          <>
            <Field label="Onespot selling price (₹, whole rupees)" htmlFor="fxb-price" hint="Leave empty to clear the price.">
              <Input id="fxb-price" type="number" inputMode="numeric" min={1} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={approve} disabled={price.trim() === ""} onCheckedChange={(v) => setApprove(v === true)} /> Approve this price now
            </label>
          </>
        )}
        <Field label="Note (optional)" htmlFor="fxb-note" hint="Saved in each record's change history.">
          <Textarea id="fxb-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {all && (
          <label className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
            <Checkbox className="mt-0.5" checked={confirmAll} onCheckedChange={(v) => setConfirmAll(v === true)} />
            <span>
              Apply to all {total} records matching the filter, not only the {rows.length} on this page.
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </FormDialog>
    </div>
  );
}
