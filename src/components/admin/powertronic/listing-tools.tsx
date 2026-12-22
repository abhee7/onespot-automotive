"use client";

// ADMIN-only listing tools on the Import & sync page. Each tool runs a dry-run preview first; the real run is only
// offered after a preview, and needs an explicit confirmation.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Eye, Loader2, Play, XCircle } from "lucide-react";
import { toast } from "sonner";
import { applyMatchingAction, applyPdfProvenanceAction, syncListingsAction } from "@/actions/admin/powertronic";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TableCard } from "../common";
import { runConfirmed } from "../reauth";

type Stat = { label: string; value: number; tone?: "ok" | "warn" | "bad" };
type Summary = { batchId: string | null; dryRun: boolean; stats: Stat[]; details: { title: string; items: string[]; tone?: "warn" | "bad" }[] };
type Run = (dryRun: boolean) => Promise<{ ok: true; data: Summary } | { ok: false; error: string }>;

type ToolDef = { key: string; title: string; description: string; applyLabel: string; after?: string; run: Run };

const n = (v: number) => v.toLocaleString("en-IN");

const TOOLS: ToolDef[] = [
  {
    key: "sync",
    title: "Sync product listings",
    description:
      "Creates or refreshes one DRAFT listing product per fitment (name, specs, tags, PDF MRP as source price) and links it. Never changes a listing's Onespot price, approval or publish state; admin-edited listings are skipped.",
    applyLabel: "Sync listings",
    run: async (dryRun) => {
      const r = await runConfirmed(() => syncListingsAction(dryRun));
      if (!r.ok) return r;
      const d = r.data;
      return {
        ok: true,
        data: {
          batchId: d.batchId,
          dryRun: d.dryRun,
          stats: [
            { label: "Fitments", value: d.total },
            { label: d.dryRun ? "Would create" : "Created", value: d.created, tone: d.created ? "ok" : undefined },
            { label: d.dryRun ? "Would update" : "Updated", value: d.updated, tone: d.updated ? "ok" : undefined },
            { label: "Unchanged", value: d.unchanged },
            { label: "Skipped (admin-edited)", value: d.skippedEdited, tone: d.skippedEdited ? "warn" : undefined },
            { label: "Errors", value: d.errors.length, tone: d.errors.length ? "bad" : undefined },
          ],
          details: [
            { title: `Shop by Bike compatibility: ${n(d.compatibilityCreated)} created, ${n(d.compatibilityUpdated)} updated, ${n(d.compatibilityRemoved)} removed`, items: [] },
            { title: "Errors", items: d.errors.map((e) => `${e.ref ?? "?"}: ${e.error}`), tone: "bad" },
          ],
        },
      };
    },
  },
  {
    key: "pdf",
    title: "Apply PDF provenance",
    description:
      "Reads data/powertronic-2026-products.json and records the PDF file, page, extraction date, currency and the exact printed manufacturer / model / year text. Never changes the reference MRP or the display names; differences are reported.",
    applyLabel: "Apply PDF provenance",
    run: async (dryRun) => {
      const r = await runConfirmed(() => applyPdfProvenanceAction(dryRun));
      if (!r.ok) return r;
      const d = r.data;
      return {
        ok: true,
        data: {
          batchId: d.batchId,
          dryRun: d.dryRun,
          stats: [
            { label: "PDF rows", value: d.total },
            { label: d.dryRun ? "Would update" : "Updated", value: d.updated, tone: d.updated ? "ok" : undefined },
            { label: "Unchanged", value: d.unchanged },
            { label: "Skipped (admin-edited)", value: d.skippedEdited, tone: d.skippedEdited ? "warn" : undefined },
            { label: "Unmatched", value: d.unmatched.length, tone: d.unmatched.length ? "warn" : undefined },
            { label: "Errors", value: d.errors.length, tone: d.errors.length ? "bad" : undefined },
          ],
          details: [
            { title: "MRP mismatches (reported, not written)", items: d.mrpMismatches.map((m) => `${m.ref}: PDF ${m.pdfMrp ?? "none"} vs stored ${m.referenceMrp ?? "none"}`), tone: "warn" },
            { title: "Printed text differs from the display text", items: d.printedTextDifferences.map((p) => `${p.ref} ${p.field}: “${p.printed}” vs “${p.stored}”`) },
            { title: "Unmatched rows", items: d.unmatched, tone: "warn" },
            { title: "Errors", items: d.errors.map((e) => `${e.ref ?? "?"}: ${e.error}`), tone: "bad" },
          ],
        },
      };
    },
  },
  {
    key: "matching",
    title: "Apply official matching",
    description:
      "Reads data/powertronic-2026-matching.json and records the ECU generation (with official source URLs), the official product page, the MRP check against the official site and the image match. Admin-edited records are skipped.",
    applyLabel: "Apply official matching",
    after: "Next: run “Sync product listings” so listing names, specs and tags pick up the verified V3 / V4 generations.",
    run: async (dryRun) => {
      const r = await runConfirmed(() => applyMatchingAction(dryRun));
      if (!r.ok) return r;
      const d = r.data;
      return {
        ok: true,
        data: {
          batchId: d.batchId,
          dryRun: d.dryRun,
          stats: [
            { label: "Matching rows", value: d.total },
            { label: d.dryRun ? "Would update" : "Updated", value: d.updated, tone: d.updated ? "ok" : undefined },
            { label: "Field changes", value: d.fieldChanges },
            { label: "Unchanged", value: d.unchanged },
            { label: "Skipped (admin-edited)", value: d.skippedEdited, tone: d.skippedEdited ? "warn" : undefined },
            { label: "Errors", value: d.errors.length, tone: d.errors.length ? "bad" : undefined },
          ],
          details: [{ title: "Errors", items: d.errors.map((e) => `${e.ref ?? "?"}: ${e.error}`), tone: "bad" }],
        },
      };
    },
  },
];

function StatBox({ s }: { s: Stat }) {
  const color = s.tone === "ok" ? "text-success" : s.tone === "warn" ? "text-warning" : s.tone === "bad" ? "text-danger" : "";
  return (
    <div className="rounded-lg border border-line px-3 py-2">
      <p className="text-xs text-text-muted">{s.label}</p>
      <p className={`text-lg font-bold ${color}`}>{n(s.value)}</p>
    </div>
  );
}

function Tool({ t }: { t: ToolDef }) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "preview" | "apply">(null);
  const [preview, setPreview] = useState<Summary | null>(null);
  const [result, setResult] = useState<Summary | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go(dryRun: boolean) {
    setBusy(dryRun ? "preview" : "apply");
    setError(null);
    try {
      const r = await t.run(dryRun);
      if (!r.ok) {
        setError(r.error);
        toast.error(r.error);
        return;
      }
      if (dryRun) {
        setPreview(r.data);
        setResult(null);
        setConfirm(false);
      } else {
        setResult(r.data);
        setPreview(null);
        setConfirm(false);
        toast.success(`${t.title}: done`);
        router.refresh();
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  const shown = result ?? preview;
  return (
    <TableCard className="space-y-3 p-5">
      <div>
        <h3 className="font-heading text-sm font-semibold">{t.title}</h3>
        <p className="mt-0.5 text-sm text-text-muted">{t.description}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => void go(true)}>
          {busy === "preview" ? <Loader2 className="animate-spin" /> : <Eye />} Preview (dry run)
        </Button>
        {preview && (
          <>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={confirm} onCheckedChange={(v) => setConfirm(v === true)} /> I reviewed the preview — apply it
            </label>
            <Button type="button" variant="brand" size="sm" disabled={!!busy || !confirm} onClick={() => void go(false)}>
              {busy === "apply" ? <Loader2 className="animate-spin" /> : <Play />} {t.applyLabel}
            </Button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {shown && (
        <div className="space-y-2" aria-live="polite">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {shown.stats.some((s) => s.tone === "bad" && s.value > 0) ? <XCircle className="size-4 text-warning" /> : <CheckCircle2 className="size-4 text-success" />}
            {shown.dryRun ? "Preview — nothing was written." : "Applied."}
            {shown.batchId && (
              <Link href={`/admin/powertronic/history?batch=${shown.batchId}`} className="font-normal text-brand hover:underline">
                View batch log
              </Link>
            )}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {shown.stats.map((s) => (
              <StatBox key={s.label} s={s} />
            ))}
          </div>
          {shown.details.map((d) =>
            d.items.length || !d.tone ? (
              <details key={d.title} className="text-sm" open={d.tone === "bad" && d.items.length > 0}>
                <summary className={`cursor-pointer ${d.tone === "bad" ? "text-danger" : d.tone === "warn" ? "text-warning" : "text-text-muted"}`}>
                  {d.title}
                  {d.items.length ? ` (${d.items.length})` : ""}
                </summary>
                {d.items.length > 0 && (
                  <ul className="mt-1 max-h-56 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-text-muted">
                    {d.items.map((i, k) => (
                      <li key={k}>{i}</li>
                    ))}
                  </ul>
                )}
              </details>
            ) : null,
          )}
          {!shown.dryRun && t.after && <p className="rounded-lg border border-brand/30 bg-brand-soft/40 px-3 py-2 text-sm">{t.after}</p>}
        </div>
      )}
      {!shown && t.after && <p className="text-xs text-text-muted">{t.after}</p>}
    </TableCard>
  );
}

export function ListingTools() {
  return (
    <div className="space-y-4">
      {TOOLS.map((t) => (
        <Tool key={t.key} t={t} />
      ))}
    </div>
  );
}
