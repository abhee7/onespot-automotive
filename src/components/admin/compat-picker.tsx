"use client";

import { useMemo, useState } from "react";
import { Info, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { setFitmentVerifiedAction } from "@/actions/admin/catalogue";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Pill } from "./common";
import { runConfirmed } from "./reauth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type BikeOption = { id: string; brandId: string; brandName: string; model: string; yearFrom: number; yearTo: number | null };
export type CompatRow = {
  /** present for rows already saved in the database */
  id?: string;
  source?: "MANUAL" | "IMPORTED";
  evidence?: string | null;
  motorcycleId: string;
  yearFrom: number | null;
  yearTo: number | null;
  notes: string;
  verified: boolean;
};

const range = (from: number, to: number | null) => `${from}–${to ?? "present"}`;
const newRow = (id: string): CompatRow => ({ motorcycleId: id, yearFrom: null, yearTo: null, notes: "", verified: false });

export function CompatibilityPicker({ value, onChange, bikes, canVerify = true }: { value: CompatRow[]; onChange: (v: CompatRow[]) => void; bikes: BikeOption[]; /** may mark fitment verified */ canVerify?: boolean }) {
  const [q, setQ] = useState("");
  const selected = useMemo(() => new Set(value.map((v) => v.motorcycleId)), [value]);
  const byId = useMemo(() => new Map(bikes.map((b) => [b.id, b])), [bikes]);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const map = new Map<string, { name: string; items: BikeOption[] }>();
    for (const b of bikes) {
      if (needle && !`${b.brandName} ${b.model}`.toLowerCase().includes(needle)) continue;
      const g = map.get(b.brandId) ?? { name: b.brandName, items: [] };
      g.items.push(b);
      map.set(b.brandId, g);
    }
    return [...map.entries()];
  }, [bikes, q]);

  function toggle(id: string) {
    onChange(selected.has(id) ? value.filter((v) => v.motorcycleId !== id) : [...value, newRow(id)]);
  }
  function addAll(items: BikeOption[]) {
    const add = items.filter((b) => !selected.has(b.id)).map((b) => newRow(b.id));
    if (add.length) onChange([...value, ...add]);
  }
  function patch(id: string, p: Partial<CompatRow>) {
    onChange(value.map((v) => (v.motorcycleId === id ? { ...v, ...p } : v)));
  }
  const yearVal = (s: string) => (s === "" ? null : Number(s));
  async function setVerified(row: CompatRow, next: boolean) {
    if (!row.id) return;
    patch(row.motorcycleId, { verified: next });
    try {
      const r = await runConfirmed(() => setFitmentVerifiedAction(row.id!, next));
      if (r.ok) toast.success(next ? "Fitment verified" : "Fitment marked unverified");
      else {
        toast.error(r.error);
        patch(row.motorcycleId, { verified: !next });
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
      patch(row.motorcycleId, { verified: !next });
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-sm border border-line">
        <div className="relative border-b border-line">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search motorcycles by brand or model…" aria-label="Search motorcycles" className="rounded-none border-0 pl-9 focus-visible:ring-0" />
        </div>
        <div className="max-h-64 overflow-y-auto">
          {groups.length === 0 && <p className="p-4 text-center text-sm text-text-muted">No motorcycles match.</p>}
          {groups.map(([brandId, g]) => {
            const remaining = g.items.filter((b) => !selected.has(b.id)).length;
            return (
              <div key={brandId}>
                <div className="sticky top-0 flex items-center justify-between bg-surface-2 px-3 py-1.5">
                  <span className="font-heading text-xs font-semibold uppercase tracking-wider">{g.name}</span>
                  <Button type="button" variant="ghost" size="xs" disabled={remaining === 0} onClick={() => addAll(g.items)}>
                    <Plus /> Add all {g.name} models{remaining > 0 && remaining < g.items.length ? ` (${remaining})` : ""}
                  </Button>
                </div>
                <ul>
                  {g.items.map((b) => (
                    <li key={b.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-surface-2/60">
                        <Checkbox checked={selected.has(b.id)} onCheckedChange={() => toggle(b.id)} />
                        <span className="flex-1">{b.model}</span>
                        <span className="text-xs text-text-muted">{range(b.yearFrom, b.yearTo)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-text-muted">{value.length} compatible model{value.length === 1 ? "" : "s"} selected</p>
        {value.map((row) => {
          const m = byId.get(row.motorcycleId);
          if (!m) return null;
          const end = m.yearTo ?? new Date().getFullYear();
          const effFrom = row.yearFrom ?? m.yearFrom;
          const effTo = row.yearTo ?? m.yearTo;
          const all = row.yearFrom == null && row.yearTo == null;
          const bad = (row.yearFrom != null && (row.yearFrom < m.yearFrom || row.yearFrom > end)) || (row.yearTo != null && (row.yearTo < m.yearFrom || row.yearTo > end)) || (row.yearFrom != null && row.yearTo != null && row.yearFrom > row.yearTo);
          return (
            <div key={row.motorcycleId} className="space-y-2 rounded-sm border border-line bg-surface-2/40 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                    {m.brandName} {m.model}
                    {row.id && <Pill tone={row.source === "IMPORTED" ? "blue" : "gray"}>{row.source === "IMPORTED" ? "Imported" : "Manual"}</Pill>}
                    {row.evidence && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label="Show source evidence" className="text-text-muted hover:text-brand">
                            <Info className="size-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Evidence: “{row.evidence}”</TooltipContent>
                      </Tooltip>
                    )}
                  </p>
                  <p className={cn("text-xs", bad ? "text-danger" : "text-text-muted")}>{bad ? `Years must be within ${range(m.yearFrom, m.yearTo)}` : all ? `All years (${range(m.yearFrom, m.yearTo)})` : range(effFrom, effTo)}</p>
                </div>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${m.model}`} onClick={() => toggle(row.motorcycleId)}>
                  <Trash2 />
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[110px_110px_1fr_auto]">
                <Input type="number" min={m.yearFrom} max={end} placeholder={`From (${m.yearFrom})`} aria-label={`${m.model} year from`} value={row.yearFrom ?? ""} onChange={(e) => patch(row.motorcycleId, { yearFrom: yearVal(e.target.value) })} />
                <Input type="number" min={m.yearFrom} max={end} placeholder={`To (${m.yearTo ?? "present"})`} aria-label={`${m.model} year to`} value={row.yearTo ?? ""} onChange={(e) => patch(row.motorcycleId, { yearTo: yearVal(e.target.value) })} />
                <Input placeholder="Notes (optional)" aria-label={`${m.model} notes`} value={row.notes} onChange={(e) => patch(row.motorcycleId, { notes: e.target.value })} />
                {row.id ? (
                  <label className="flex items-center gap-2 text-xs text-text-muted">
                    <Switch size="sm" checked={row.verified} disabled={!canVerify} aria-label={`${m.model} verified`} onCheckedChange={(v) => void setVerified(row, v)} /> Verified
                  </label>
                ) : (
                  <label className="flex items-center gap-2 text-xs text-text-muted">
                    <Checkbox checked={row.verified} disabled={!canVerify} onCheckedChange={(v) => patch(row.motorcycleId, { verified: v === true })} /> Verified fit
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

