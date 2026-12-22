"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, BadgeCheck, BadgeIndianRupee, CircleSlash, Copy, Cpu, Eye, EyeOff, Globe, GlobeLock, ListChecks, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  bulkActiveAction,
  bulkApproveAction,
  bulkGenerationAction,
  bulkPriceAction,
  bulkPublishAction,
  bulkStatusAction,
} from "@/actions/admin/powertronic";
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
import {
  BULK_MAX,
  ECU_GENERATION_LABEL,
  ECU_GENERATION_STATUSES,
  generationEvidenceIssues,
  isOfficialSourceUrl,
  needsOfficialGenerationProof,
  splitUrls,
  type BulkTarget,
  type EcuGenerationStatusValue,
  type FitmentFilters,
} from "@/validations/powertronic";
import { STICKY_ACTIONS } from "../catalogue-ui";
import { ActiveBadge, EmptyRow, Pill, TableCard } from "../common";
import { Field } from "../form-bits";
import { FitmentStatusPill, GenerationPill, ImageMatchPill, ListingStatusPill, Money, MrpVerificationPill } from "./ui";
import { runConfirmed } from "../reauth";

export type FitmentRow = {
  id: string;
  ref: string | null;
  manufacturer: string;
  modelName: string;
  variant: string | null;
  yearLabel: string;
  referenceMrp: number | null;
  mrpConfirmed: boolean;
  mrpVerification: string;
  pdfPage: number | null;
  generationStatus: string;
  imageMatchStatus: string | null;
  /** The motorcycle-specific listing product (Onespot price, approval and publish state); null = not synced yet. */
  listing: { id: string; sku: string | null; status: string; price: number; priceApproved: boolean } | null;
  status: string;
  sourceType: string;
  lastVerifiedAt: string | null;
  duplicates: number;
  isActive: boolean;
  motorcycle: string | null;
};

type DialogKind = null | "status" | "generation" | "price" | "approve" | "unapprove" | "publish" | "unpublish" | "activate" | "deactivate";
type Kind = Exclude<DialogKind, null>;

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

const ADMIN_ONLY_KINDS: Kind[] = ["price", "approve", "unapprove"];

export function FitmentTable({ rows, isAdmin, filters, total }: { rows: FitmentRow[]; isAdmin: boolean; filters: FitmentFilters; total: number }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  /** "Select all matching filter": the action targets every record matching `filters` (count confirmed in the dialog). */
  const [allMatching, setAllMatching] = useState(false);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState<{ title: string; result: BulkResult } | null>(null);

  // form state for dialogs
  const [status, setStatus] = useState<FitmentStatusValue>("NEEDS_VERIFICATION");
  const [proof, setProof] = useState<"OFFICIAL_WEBSITE" | "MANUFACTURER_CONFIRMATION">("OFFICIAL_WEBSITE");
  const [url, setUrl] = useState("");
  const [gen, setGen] = useState<EcuGenerationStatusValue>("V3_VERIFIED");
  const [genUrls, setGenUrls] = useState("");
  const [note, setNote] = useState("");
  const [price, setPrice] = useState("");
  const [approve, setApprove] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const ids = rows.map((r) => r.id);
  const pageAllOn = ids.length > 0 && ids.every((i) => sel.has(i));
  const n = allMatching ? total : sel.size;
  const plural = `${n} record${n === 1 ? "" : "s"}`;
  const tooMany = allMatching && total > BULK_MAX;

  const toggle = (id: string) => {
    setAllMatching(false);
    setSel((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  function clearSelection() {
    setSel(new Set());
    setAllMatching(false);
  }

  function open(kind: Kind) {
    setErr(null);
    setNote("");
    setUrl("");
    setGenUrls("");
    setPrice("");
    setApprove(false);
    setConfirmAll(false);
    setDialog(kind);
  }

  const target = (): BulkTarget => (allMatching ? { match: { filters, expected: total } } : { ids: [...sel] });

  async function run(title: string, fn: () => Promise<AdminResult<BulkResult>>) {
    setRunning(true);
    setErr(null);
    try {
      const r = await runConfirmed(() => fn());
      if (!r.ok) {
        const fe = r.fieldErrors ? Object.values(r.fieldErrors).flat().filter(Boolean)[0] : undefined;
        setErr(fe ?? r.error);
        toast.error(fe ?? r.error);
        return;
      }
      const d = r.data;
      setOutcome({ title, result: d });
      const msg = `${title}: ${d.updated} updated, ${d.unchanged} unchanged${d.skipped.length ? `, ${d.skipped.length} skipped` : ""}${d.autoUnpublished.length ? `, ${d.autoUnpublished.length} unpublished` : ""}`;
      if (d.skipped.length || d.autoUnpublished.length) toast.warning(msg);
      else toast.success(msg);
      setDialog(null);
      clearSelection();
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setRunning(false);
    }
  }

  function submit() {
    if (allMatching && !confirmAll) return setErr(`Tick the box to confirm the change to all ${total} matching records.`);
    const t = target();
    const noteOrUndef = note.trim() || undefined;
    switch (dialog) {
      case "status": {
        if (status === "OFFICIALLY_VERIFIED") {
          if (proof === "OFFICIAL_WEBSITE" && !isOfficialSourceUrl(url)) return setErr("Enter an official source URL on racedynamics.com or powertronicecu.com.");
          if (proof === "MANUFACTURER_CONFIRMATION" && !note.trim()) return setErr("Describe the manufacturer confirmation (who, when, how).");
        }
        return run(`Set status → ${FITMENT_STATUS_LABEL[status]}`, () =>
          bulkStatusAction({
            ...t,
            status,
            proof: status === "OFFICIALLY_VERIFIED" ? proof : undefined,
            sourceUrl: status === "OFFICIALLY_VERIFIED" && proof === "OFFICIAL_WEBSITE" ? url.trim() : undefined,
            note: noteOrUndef,
          }),
        );
      }
      case "generation": {
        const sourceUrls = splitUrls(genUrls);
        const issue = generationEvidenceIssues({ status: gen, sourceUrls, notes: note })[0];
        if (issue) return setErr(issue.message);
        return run(`Set ECU generation → ${ECU_GENERATION_LABEL[gen]}`, () => bulkGenerationAction({ ...t, generationStatus: gen, sourceUrls, note: note.trim() }));
      }
      case "price": {
        const v = price.trim();
        const num = v === "" ? null : Number(v);
        if (num !== null && (!Number.isInteger(num) || num < 1)) return setErr("Enter a whole number of rupees (at least ₹1), or leave empty to clear the price.");
        return run(num === null ? "Clear Onespot price" : "Set Onespot price", () => bulkPriceAction({ ...t, price: num, approve: num !== null && approve, note: noteOrUndef }));
      }
      case "approve":
      case "unapprove":
        return run(dialog === "approve" ? "Approve price" : "Unapprove price", () => bulkApproveAction({ ...t, approved: dialog === "approve", note: noteOrUndef }));
      case "publish":
      case "unpublish":
        return run(dialog === "publish" ? "Publish listings" : "Unpublish listings", () => bulkPublishAction({ ...t, publish: dialog === "publish", note: noteOrUndef }));
      case "activate":
      case "deactivate":
        return run(dialog === "activate" ? "Activate" : "Deactivate", () => bulkActiveAction({ ...t, isActive: dialog === "activate", note: noteOrUndef }));
    }
  }

  const btn = (kind: Kind, label: string, icon: React.ReactNode) => {
    const adminOnly = ADMIN_ONLY_KINDS.includes(kind);
    const disabled = n === 0 || running || tooMany || (adminOnly && !isAdmin);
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
          <TooltipContent>Only an admin can change prices or approvals.</TooltipContent>
        </Tooltip>
      );
    }
    return <span key={kind}>{b}</span>;
  };

  const titles: Record<Kind, string> = {
    status: `Set fitment status for ${plural}`,
    generation: `Set ECU generation for ${plural}`,
    price: `Set Onespot price for ${plural}`,
    approve: `Approve the Onespot price of ${plural}?`,
    unapprove: `Unapprove the Onespot price of ${plural}?`,
    publish: `Publish the listings of ${plural}?`,
    unpublish: `Unpublish the listings of ${plural}?`,
    activate: `Activate ${plural}?`,
    deactivate: `Deactivate ${plural}?`,
  };
  const bodies: Record<Kind, string> = {
    status: "Every change is written to each record's history. Officially verified needs proof: an official Race Dynamics / PowerTRONIC page, or a written manufacturer confirmation.",
    generation:
      "Replaces each record's generation status, source URLs and notes. V3 / V4 / multiple versions need at least one official https URL on powertronicecu.com or racedynamics.com. A published listing that no longer passes the publish rules is moved back to draft.",
    price: "Sets the Onespot selling price on each record's listing product (logged in the price history). A changed price loses its approval unless you approve it here. Leave empty to clear the price. Records without a listing product are skipped.",
    approve: "Customers can see the Onespot price once the listing is published. Listings without a price are skipped and listed.",
    unapprove: "The price is no longer approved; published listings are moved back to draft because they no longer pass the publish rules.",
    publish: "Each listing is re-checked against the publish rules. Rows that fail are skipped and listed with the reasons.",
    unpublish: "The listing products go back to draft and disappear from the storefront. Nothing is deleted.",
    activate: "Active records are shown to customers according to their status.",
    deactivate: "Inactive records are hidden from customers. Published listings that no longer pass the publish rules go back to draft. Nothing is deleted.",
  };

  const noteRequired = (dialog === "status" && status === "OFFICIALLY_VERIFIED" && proof === "MANUFACTURER_CONFIRMATION") || dialog === "generation";
  const noteLabel =
    dialog === "status" && status === "OFFICIALLY_VERIFIED" && proof === "MANUFACTURER_CONFIRMATION"
      ? "Confirmation details"
      : dialog === "generation"
        ? "Generation notes (what was checked)"
        : "Note (optional)";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {btn("status", "Set status", <ListChecks />)}
        {btn("generation", "Set generation", <Cpu />)}
        {btn("price", "Set price", <BadgeIndianRupee />)}
        {btn("approve", "Approve price", <BadgeCheck />)}
        {btn("unapprove", "Unapprove price", <CircleSlash />)}
        {btn("publish", "Publish", <Globe />)}
        {btn("unpublish", "Unpublish", <GlobeLock />)}
        {btn("activate", "Activate", <Eye />)}
        {btn("deactivate", "Deactivate", <EyeOff />)}
        <span className="text-xs text-text-muted">{n > 0 ? `${n} selected${allMatching ? " (all matching the filter)" : ""}` : "Select rows to enable bulk actions"}</span>
        {n > 0 && (
          <Button type="button" size="sm" variant="ghost" onClick={clearSelection}>
            Clear selection
          </Button>
        )}
      </div>

      {pageAllOn && total > rows.length && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-brand/30 bg-brand-soft/40 px-3 py-2 text-sm" role="status">
          {allMatching ? (
            <>
              <span>
                All <strong>{total}</strong> records matching the current filter are selected.
                {tooMany && <span className="text-danger"> That is more than {BULK_MAX} — narrow the filters.</span>}
              </span>
              <button type="button" className="text-brand hover:underline" onClick={() => setAllMatching(false)}>
                Select only the {rows.length} on this page
              </button>
            </>
          ) : (
            <>
              <span>All {rows.length} records on this page are selected.</span>
              <button type="button" className="font-medium text-brand hover:underline" onClick={() => setAllMatching(true)}>
                Select all {total} records matching the filter
              </button>
            </>
          )}
        </div>
      )}

      {outcome && (
        <div className="space-y-1 rounded-lg border border-line bg-surface-2/40 p-3 text-sm" aria-live="polite">
          <p className="font-medium">
            {outcome.title}: {outcome.result.updated} updated · {outcome.result.unchanged} unchanged · {outcome.result.skipped.length} skipped
            {outcome.result.autoUnpublished.length > 0 && ` · ${outcome.result.autoUnpublished.length} listing(s) moved back to draft`}
          </p>
          {outcome.result.skipped.length > 0 && (
            <>
              <p className="text-xs font-medium">Skipped rows and why:</p>
              <ul className="max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-text-muted">
                {outcome.result.skipped.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/powertronic/${s.id}`} className="hover:text-brand">
                      {s.label}
                    </Link>
                    : {s.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
          {outcome.result.autoUnpublished.length > 0 && (
            <>
              <p className="text-xs font-medium text-warning">Moved back to draft (no longer passes the publish rules):</p>
              <ul className="max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-text-muted">
                {outcome.result.autoUnpublished.map((s) => (
                  <li key={s.id}>
                    {s.label}: {s.reason}
                  </li>
                ))}
              </ul>
            </>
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
                  checked={pageAllOn}
                  onCheckedChange={(v) => {
                    setAllMatching(false);
                    setSel(v === true ? new Set([...sel, ...ids]) : new Set([...sel].filter((i) => !ids.includes(i))));
                  }}
                />
              </TableHead>
              <TableHead>Ref</TableHead>
              <SortHead k="manufacturer">Manufacturer</SortHead>
              <SortHead k="model">Model</SortHead>
              <SortHead k="year">Years</SortHead>
              <TableHead className="text-right">PDF p.</TableHead>
              <TableHead>Generation</TableHead>
              <TableHead className="text-right">Ref. MRP</TableHead>
              <TableHead className="text-right">Onespot price</TableHead>
              <TableHead>Listing</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden xl:table-cell">Image</TableHead>
              <TableHead className="hidden 2xl:table-cell">Verified</TableHead>
              <TableHead>Flags</TableHead>
              <TableHead className={STICKY_ACTIONS}>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow colSpan={15} message="No records match. Clear the filters or import the PowerTRONIC CSV." />}
            {rows.map((r) => (
              <TableRow key={r.id} data-state={allMatching || sel.has(r.id) ? "selected" : undefined} className={r.isActive ? undefined : "opacity-70"}>
                <TableCell>
                  <Checkbox aria-label={`Select ${r.modelName} ${r.yearLabel}`} checked={allMatching || sel.has(r.id)} onCheckedChange={() => toggle(r.id)} />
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
                <TableCell className="whitespace-nowrap text-right tabular-nums text-text-muted">{r.pdfPage ?? "—"}</TableCell>
                <TableCell>
                  <GenerationPill status={r.generationStatus} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Money value={r.referenceMrp} />
                  <span className="mt-0.5 block">
                    <MrpVerificationPill value={r.mrpVerification} />
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  {r.listing ? (
                    <>
                      <Money value={r.listing.price} empty="Not set" />
                      {r.listing.price > 0 && (
                        <span className="block text-[11px]">{r.listing.priceApproved ? <span className="text-success">Approved</span> : <span className="text-warning">Awaiting approval</span>}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-xs text-text-muted">—</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <ListingStatusPill status={r.listing?.status} />
                  {r.listing && (
                    <Link href={`/admin/products/${r.listing.id}`} className="mt-0.5 block font-mono text-[11px] text-text-muted hover:text-brand">
                      {r.listing.sku ?? "No SKU"}
                    </Link>
                  )}
                </TableCell>
                <TableCell>
                  <FitmentStatusPill status={r.status} />
                </TableCell>
                <TableCell className="hidden xl:table-cell">
                  <ImageMatchPill value={r.imageMatchStatus} />
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-xs text-text-muted 2xl:table-cell">{r.lastVerifiedAt ? formatDate(r.lastVerifiedAt) : "—"}</TableCell>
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
                <TableCell className={STICKY_ACTIONS}>
                  <Link href={`/admin/powertronic/${r.id}`} className="text-xs font-medium text-brand hover:underline">
                    Open
                  </Link>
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
                {dialog === "generation" && (
                  <>
                    <Field label="ECU generation" required>
                      <Select
                        value={gen}
                        onValueChange={(v) => {
                          setGen(v as EcuGenerationStatusValue);
                          setErr(null);
                        }}
                      >
                        <SelectTrigger aria-label="ECU generation" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ECU_GENERATION_STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {ECU_GENERATION_LABEL[s]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field
                      label="Source URLs (one per line)"
                      htmlFor="bulk-gen-urls"
                      required={gen !== "NEEDS_MANUFACTURER_CONFIRMATION"}
                      hint={needsOfficialGenerationProof(gen) ? "At least one official https page on powertronicecu.com or racedynamics.com." : "The page(s) you checked."}
                    >
                      <Textarea id="bulk-gen-urls" rows={3} className="font-mono text-xs" placeholder="https://powertronicecu.com/…" value={genUrls} onChange={(e) => setGenUrls(e.target.value)} />
                    </Field>
                  </>
                )}
                {dialog === "price" && (
                  <>
                    <Field label="Onespot selling price (₹, whole rupees)" htmlFor="bulk-price" hint="Leave empty to clear the price.">
                      <Input id="bulk-price" type="number" inputMode="numeric" min={1} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
                    </Field>
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox checked={approve} onCheckedChange={(v) => setApprove(v === true)} disabled={price.trim() === ""} /> Approve this price now
                    </label>
                  </>
                )}
                <Field label={noteLabel} htmlFor="bulk-note" required={noteRequired} hint="Saved in each record's change history.">
                  <Textarea id="bulk-note" rows={2} maxLength={dialog === "generation" ? 2000 : 500} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                {allMatching && (
                  <label className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                    <Checkbox checked={confirmAll} onCheckedChange={(v) => setConfirmAll(v === true)} className="mt-0.5" />
                    <span>
                      Apply to <strong>all {total} records</strong> matching the current filter — not only the {rows.length} shown on this page. If the number of matching records changes
                      before you apply, nothing is changed.
                    </span>
                  </label>
                )}
                {err && (
                  <p role="alert" className="text-sm text-danger">
                    {err}
                  </p>
                )}
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setDialog(null)} disabled={running}>
                    Cancel
                  </Button>
                  <Button type="submit" variant={dialog === "deactivate" || dialog === "unpublish" ? "destructive" : "brand"} disabled={running || (allMatching && !confirmAll)}>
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
