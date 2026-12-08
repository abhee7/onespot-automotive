"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, BadgeCheck, BadgeIndianRupee, CircleSlash, Eye, EyeOff, ListChecks, Loader2, Copy } from "lucide-react";
import { toast } from "sonner";
import { bulkActiveAction, bulkApproveAction, bulkPriceAction, bulkStatusAction } from "@/actions/admin/powertronic";
import type { AdminResult } from "@/actions/admin/result";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDate } from "@/lib/format";
import { FITMENT_STATUSES, FITMENT_STATUS_LABEL, type FitmentStatusValue } from "@/lib/powertronic/constants";
import type { BulkResult } from "@/services/admin/powertronic";
import { isOfficialSourceUrl } from "@/validations/powertronic";
import { ActiveBadge, EmptyRow, Pill, TableCard } from "../common";
import { Field } from "../form-bits";
import { FitmentStatusPill, Money, sourceLabel } from "./ui";

export type FitmentRow = {
  id: string;
  ref: string | null;
  manufacturer: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  ecuVersion: string | null;
  referenceMrp: number | null;
  mrpConfirmed: boolean;
  onespotPrice: number | null;
  priceApproved: boolean;
  status: string;
  sourceType: string;
  lastVerifiedAt: string | null;
  duplicates: number;
  isActive: boolean;
  motorcycle: string | null;
};

type DialogKind = null | "status" | "price" | "approve" | "unapprove" | "activate" | "deactivate";

function SortHead({ k, children, className }: { k: "manufacturer" | "model" | "year"; children: React.ReactNode; className?: string }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const sort = sp.get("sort") ?? "manufacturer";
  const dir = sp.get("dir") === "desc" ? "desc" : "asc";
  const active = sort === k;
  const p = new URLSearchParams(sp.toString());
  p.set("sort", k);
  p.set("dir", active && dir === "asc" ? "desc" : "asc");
  p.delete("page");
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={`${pathname}?${p.toString()}`} className={`inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`} scroll={false}>
        {children} <Icon className="size-3.5 opacity-70" />
      </Link>
    </TableHead>
  );
}

export function FitmentTable({ rows, isAdmin }: { rows: FitmentRow[]; isAdmin: boolean }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState<{ title: string; result: BulkResult } | null>(null);

  // form state for dialogs
  const [status, setStatus] = useState<FitmentStatusValue>("NEEDS_VERIFICATION");
  const [proof, setProof] = useState<"OFFICIAL_WEBSITE" | "MANUFACTURER_CONFIRMATION">("OFFICIAL_WEBSITE");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [price, setPrice] = useState("");
  const [approve, setApprove] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const ids = rows.map((r) => r.id);
  const allOn = ids.length > 0 && ids.every((i) => sel.has(i));
  const n = sel.size;
  const plural = `${n} record${n === 1 ? "" : "s"}`;

  const toggle = (id: string) =>
    setSel((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function open(kind: DialogKind) {
    setErr(null);
    setNote("");
    setUrl("");
    setPrice("");
    setApprove(false);
    setDialog(kind);
  }

  async function run(title: string, fn: () => Promise<AdminResult<BulkResult>>) {
    setRunning(true);
    setErr(null);
    try {
      const r = await fn();
      if (!r.ok) {
        const fe = r.fieldErrors ? Object.values(r.fieldErrors).flat().filter(Boolean)[0] : undefined;
        setErr(fe ?? r.error);
        toast.error(fe ?? r.error);
        return;
      }
      const d = r.data;
      setOutcome({ title, result: d });
      const msg = `${title}: ${d.updated} updated, ${d.unchanged} unchanged${d.skipped.length ? `, ${d.skipped.length} skipped` : ""}`;
      if (d.skipped.length) toast.warning(msg);
      else toast.success(msg);
      setDialog(null);
      setSel(new Set());
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setRunning(false);
    }
  }

  function submit() {
    const list = [...sel];
    const noteOrUndef = note.trim() || undefined;
    switch (dialog) {
      case "status": {
        if (status === "OFFICIALLY_VERIFIED") {
          if (proof === "OFFICIAL_WEBSITE" && !isOfficialSourceUrl(url)) return setErr("Enter an official source URL on racedynamics.com or powertronicecu.com.");
          if (proof === "MANUFACTURER_CONFIRMATION" && !note.trim()) return setErr("Describe the manufacturer confirmation (who, when, how).");
        }
        return run(`Set status → ${FITMENT_STATUS_LABEL[status]}`, () =>
          bulkStatusAction({
            ids: list,
            status,
            proof: status === "OFFICIALLY_VERIFIED" ? proof : undefined,
            sourceUrl: status === "OFFICIALLY_VERIFIED" && proof === "OFFICIAL_WEBSITE" ? url.trim() : undefined,
            note: noteOrUndef,
          }),
        );
      }
      case "price": {
        const v = price.trim();
        const num = v === "" ? null : Number(v);
        if (num !== null && (!Number.isInteger(num) || num < 1)) return setErr("Enter a whole number of rupees (at least ₹1), or leave empty to clear the price.");
        return run(num === null ? "Clear Onespot price" : "Set Onespot price", () => bulkPriceAction({ ids: list, price: num, approve: num !== null && approve, note: noteOrUndef }));
      }
      case "approve":
      case "unapprove":
        return run(dialog === "approve" ? "Approve price" : "Unapprove price", () => bulkApproveAction({ ids: list, approved: dialog === "approve", note: noteOrUndef }));
      case "activate":
      case "deactivate":
        return run(dialog === "activate" ? "Activate" : "Deactivate", () => bulkActiveAction({ ids: list, isActive: dialog === "activate", note: noteOrUndef }));
    }
  }

  const btn = (kind: Exclude<DialogKind, null>, label: string, icon: React.ReactNode, adminOnly = false) => {
    const disabled = n === 0 || running || (adminOnly && !isAdmin);
    const b = (
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => open(kind)}>
        {icon} {label}
      </Button>
    );
    if (adminOnly && !isAdmin) {
      return (
        <Tooltip key={kind}>
          <TooltipTrigger asChild>
            <span tabIndex={0}>{b}</span>
          </TooltipTrigger>
          <TooltipContent>Only an admin can change prices.</TooltipContent>
        </Tooltip>
      );
    }
    return <span key={kind}>{b}</span>;
  };

  const titles: Record<Exclude<DialogKind, null>, string> = {
    status: `Set status for ${plural}`,
    price: `Set Onespot price for ${plural}`,
    approve: `Approve the Onespot price of ${plural}?`,
    unapprove: `Unapprove the Onespot price of ${plural}?`,
    activate: `Activate ${plural}?`,
    deactivate: `Deactivate ${plural}?`,
  };
  const bodies: Record<Exclude<DialogKind, null>, string> = {
    status: "Every change is written to each record's history. Officially verified needs proof: an official Race Dynamics / PowerTRONIC page, or a written manufacturer confirmation.",
    price: "Sets the Onespot selling price on every selected record. A changed price loses its approval unless you approve it here. Leave empty to clear the price.",
    approve: "Customers will see the Onespot price on these records. Records without a price are skipped and listed.",
    unapprove: "Customers will no longer see the Onespot price on these records (they will see “price on enquiry”).",
    activate: "Active records are shown to customers according to their status.",
    deactivate: "Inactive records are hidden from customers. Nothing is deleted.",
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {btn("status", "Set status", <ListChecks />)}
        {btn("price", "Set price", <BadgeIndianRupee />, true)}
        {btn("approve", "Approve price", <BadgeCheck />, true)}
        {btn("unapprove", "Unapprove price", <CircleSlash />, true)}
        {btn("activate", "Activate", <Eye />)}
        {btn("deactivate", "Deactivate", <EyeOff />)}
        <span className="text-xs text-text-muted">{n > 0 ? `${n} selected` : "Select rows to enable bulk actions"}</span>
        {n > 0 && (
          <Button type="button" size="sm" variant="ghost" onClick={() => setSel(new Set())}>
            Clear selection
          </Button>
        )}
      </div>

      {outcome && (
        <div className="space-y-1 rounded-lg border border-line bg-surface-2/40 p-3 text-sm" aria-live="polite">
          <p className="font-medium">
            {outcome.title}: {outcome.result.updated} updated · {outcome.result.unchanged} unchanged · {outcome.result.skipped.length} skipped
          </p>
          {outcome.result.skipped.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-text-muted">
              {outcome.result.skipped.slice(0, 10).map((s) => (
                <li key={s.id}>
                  {s.label}: {s.reason}
                </li>
              ))}
              {outcome.result.skipped.length > 10 && <li>…and {outcome.result.skipped.length - 10} more</li>}
            </ul>
          )}
          <button type="button" className="text-xs text-brand hover:underline" onClick={() => setOutcome(null)}>
            Dismiss
          </button>
        </div>
      )}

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
              <TableHead>Ref</TableHead>
              <SortHead k="manufacturer">Manufacturer</SortHead>
              <SortHead k="model">Model</SortHead>
              <SortHead k="year">Years</SortHead>
              <TableHead className="hidden lg:table-cell">ECU</TableHead>
              <TableHead className="text-right">Ref. MRP</TableHead>
              <TableHead className="text-right">Onespot price</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden xl:table-cell">Source</TableHead>
              <TableHead className="hidden lg:table-cell">Verified</TableHead>
              <TableHead>Flags</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow colSpan={12} message="No records match. Clear the filters or import the PowerTRONIC CSV." />}
            {rows.map((r) => (
              <TableRow key={r.id} data-state={sel.has(r.id) ? "selected" : undefined} className={r.isActive ? undefined : "opacity-70"}>
                <TableCell>
                  <Checkbox aria-label={`Select ${r.modelName} ${r.yearLabel}`} checked={sel.has(r.id)} onCheckedChange={() => toggle(r.id)} />
                </TableCell>
                <TableCell className="whitespace-nowrap font-mono text-xs text-text-muted">{r.ref ?? "—"}</TableCell>
                <TableCell className="whitespace-nowrap">{r.manufacturer}</TableCell>
                <TableCell className="min-w-44 max-w-72">
                  <Link href={`/admin/powertronic/${r.id}`} className="block font-medium hover:text-brand">
                    {r.modelName}
                  </Link>
                  {(r.variant || r.motorcycle) && (
                    <span className="block truncate text-xs text-text-muted">
                      {r.variant}
                      {r.variant && r.motorcycle ? " · " : ""}
                      {r.motorcycle ? `Linked: ${r.motorcycle}` : ""}
                    </span>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">{r.yearLabel}</TableCell>
                <TableCell className="hidden max-w-36 truncate text-text-muted lg:table-cell">{r.ecuVersion ?? "—"}</TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Money value={r.referenceMrp} />
                  {r.referenceMrp ? (
                    <span className="block text-[11px]">{r.mrpConfirmed ? <span className="text-success">Confirmed</span> : <span className="text-text-muted">Unconfirmed</span>}</span>
                  ) : null}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Money value={r.onespotPrice} empty="Not set" />
                  {r.onespotPrice ? (
                    <span className="block text-[11px]">{r.priceApproved ? <span className="text-success">Approved</span> : <span className="text-warning">Awaiting approval</span>}</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <FitmentStatusPill status={r.status} />
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-xs text-text-muted xl:table-cell">{sourceLabel(r.sourceType)}</TableCell>
                <TableCell className="hidden whitespace-nowrap text-xs text-text-muted lg:table-cell">{r.lastVerifiedAt ? formatDate(r.lastVerifiedAt) : "—"}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {r.duplicates > 0 && (
                      <Pill tone="orange">
                        <Copy className="size-3" /> Possible duplicate
                      </Pill>
                    )}
                    {!r.isActive && <ActiveBadge active={false} />}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && !running && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          {dialog && (
            <>
              <DialogHeader>
                <DialogTitle>{titles[dialog]}</DialogTitle>
                <DialogDescription>{bodies[dialog]}</DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                {dialog === "status" && (
                  <>
                    <Field label="New status" required>
                      <Select
                        value={status}
                        onValueChange={(v) => {
                          setStatus(v as FitmentStatusValue);
                          setErr(null);
                        }}
                      >
                        <SelectTrigger aria-label="New status" className="w-full">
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
                    {status === "OFFICIALLY_VERIFIED" && (
                      <>
                        <Field label="Verified using" required>
                          <Select value={proof} onValueChange={(v) => setProof(v as typeof proof)}>
                            <SelectTrigger aria-label="Verified using" className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="OFFICIAL_WEBSITE">Official website page</SelectItem>
                              <SelectItem value="MANUFACTURER_CONFIRMATION">Manufacturer confirmation</SelectItem>
                            </SelectContent>
                          </Select>
                        </Field>
                        {proof === "OFFICIAL_WEBSITE" && (
                          <Field label="Official source URL" htmlFor="bulk-url" required hint="Must be a page on racedynamics.com or powertronicecu.com that lists these motorcycles.">
                            <Input id="bulk-url" type="url" placeholder="https://racedynamics.com/…" value={url} onChange={(e) => setUrl(e.target.value)} />
                          </Field>
                        )}
                      </>
                    )}
                  </>
                )}
                {dialog === "price" && (
                  <>
                    <Field label="Onespot selling price (₹, whole rupees)" htmlFor="bulk-price" hint="Leave empty to clear the price.">
                      <Input id="bulk-price" type="number" inputMode="numeric" min={1} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
                    </Field>
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox checked={approve} onCheckedChange={(v) => setApprove(v === true)} disabled={price.trim() === ""} /> Approve this price now (customers will see it)
                    </label>
                  </>
                )}
                <Field
                  label={dialog === "status" && status === "OFFICIALLY_VERIFIED" && proof === "MANUFACTURER_CONFIRMATION" ? "Confirmation details" : "Note (optional)"}
                  htmlFor="bulk-note"
                  required={dialog === "status" && status === "OFFICIALLY_VERIFIED" && proof === "MANUFACTURER_CONFIRMATION"}
                  hint="Saved in each record's change history."
                >
                  <Textarea id="bulk-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                {err && (
                  <p role="alert" className="text-sm text-danger">
                    {err}
                  </p>
                )}
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setDialog(null)} disabled={running}>
                    Cancel
                  </Button>
                  <Button type="submit" variant={dialog === "deactivate" ? "destructive" : "brand"} disabled={running}>
                    {running && <Loader2 className="animate-spin" />} Apply to {plural}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
