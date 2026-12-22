"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, ShieldCheck, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { importCsvAction } from "@/actions/admin/powertronic";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { ImportReport } from "@/services/admin/powertronic-import";
import { TableCard } from "../common";
import { Field } from "../form-bits";
import { ConfirmDialog } from "../confirm-dialog";
import { runConfirmed } from "../reauth";

// Server actions accept at most 1 MB per request, so the CSV has to stay a little under that.
const MAX_BYTES = 900 * 1024;
const TOO_BIG = "The CSV is larger than 900 KB. Split it into smaller files and import them one by one.";
const byteSize = (text: string) => new TextEncoder().encode(text).length;

function Stat({ label, value, tone }: { label: string; value: number; tone?: "ok" | "warn" | "bad" }) {
  const color = tone === "ok" ? "text-success" : tone === "warn" ? "text-warning" : tone === "bad" ? "text-danger" : "";
  return (
    <div className="rounded-lg border border-line px-3 py-2">
      <p className="text-xs text-text-muted">{label}</p>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

export function CsvImportForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [overwriteNewer, setOverwriteNewer] = useState(false);
  const [busy, setBusy] = useState<null | "check" | "import">(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  // The text and setting that last passed "Check without importing"
  const [checked, setChecked] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  async function onFile(f: File | undefined) {
    setError(null);
    setReport(null);
    if (!f) return;
    if (f.size > MAX_BYTES) return setError(TOO_BIG);
    setCsv(await f.text());
    setFileName(f.name);
  }

  const checkKey = `${overwriteNewer ? 1 : 0}:${csv}`;

  function startImport() {
    if (checked !== checkKey || overwriteNewer) setAsking(true);
    else void run(false);
  }

  async function run(dryRun: boolean) {
    if (byteSize(csv) > MAX_BYTES) return setError(TOO_BIG);
    setAsking(false);
    setBusy(dryRun ? "check" : "import");
    setError(null);
    try {
      const r = await runConfirmed(() => importCsvAction(csv, dryRun, overwriteNewer));
      if (!r.ok) {
        setError(r.fieldErrors?.csv?.[0] ?? r.error);
        return;
      }
      setReport(r.data);
      const d = r.data;
      if (dryRun) setChecked(d.failed.length ? null : checkKey);
      const msg = `${dryRun ? "Check" : "Import"}: ${d.created} new, ${d.updated} updated, ${d.unchanged} unchanged, ${d.failed.length} failed`;
      if (d.failed.length) toast.warning(msg);
      else toast.success(msg);
      if (!dryRun) router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <TableCard className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Choose CSV file" />
          <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <FileUp /> Choose CSV file
          </Button>
          <span className="text-sm text-text-muted">{fileName ? `${fileName} · ${csv.length.toLocaleString("en-IN")} characters` : "…or paste CSV text below"}</span>
        </div>
        <Field label="CSV text" htmlFor="csv-text" hint="Use the columns from Export CSV. Rows with an id update that record; rows without an id create new records. Columns you leave out are not changed. Keep the updated_at column: it stops an old file from undoing newer edits.">
          <Textarea
            id="csv-text"
            rows={10}
            className="font-mono text-xs"
            value={csv}
            onChange={(e) => {
              setCsv(e.target.value);
              setFileName(null);
              setReport(null);
            }}
            placeholder="id,ref,manufacturer,model,variant,year_label,…"
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={overwriteNewer} onCheckedChange={(v) => setOverwriteNewer(v === true)} />
          <span>
            Overwrite newer records
            <span className="block text-text-muted">Also import rows whose record was changed after the file was exported. Those newer changes are replaced.</span>
          </span>
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={!csv.trim() || !!busy} onClick={() => void run(true)}>
            {busy === "check" ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Check without importing
          </Button>
          <Button type="button" variant="brand" disabled={!csv.trim() || !!busy} onClick={startImport}>
            {busy === "import" ? <Loader2 className="animate-spin" /> : <Upload />} Import
          </Button>
        </div>
      </TableCard>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={overwriteNewer ? "Import and overwrite newer records?" : "Import without checking first?"}
        description={
          <>
            {checked !== checkKey && <span className="block">This file has not passed “Check without importing”. Rows are written straight away, and rows with errors are skipped.</span>}
            {overwriteNewer && <span className="block">Records changed after this file was exported are replaced by the file. Those newer edits are lost.</span>}
            <span className="block">Every change is logged in the history.</span>
          </>
        }
        confirmLabel={overwriteNewer ? "Import and overwrite" : "Import now"}
        danger={overwriteNewer}
        onConfirm={() => void run(false)}
      />

      {report && (
        <TableCard className="space-y-4 p-5">
          <p className="flex items-center gap-2 font-medium">
            {report.failed.length ? <XCircle className="size-4 text-warning" /> : <CheckCircle2 className="size-4 text-success" />}
            {report.dryRun ? "Check complete — nothing was written." : "Import complete."}
            {report.batchId && (
              <Link href={`/admin/powertronic/history?batch=${report.batchId}`} className="text-sm font-normal text-brand hover:underline">
                View batch log
              </Link>
            )}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Rows" value={report.total} />
            <Stat label={report.dryRun ? "Would create" : "Created"} value={report.created} tone={report.created ? "ok" : undefined} />
            <Stat label={report.dryRun ? "Would update" : "Updated"} value={report.updated} tone={report.updated ? "ok" : undefined} />
            <Stat label="Unchanged" value={report.unchanged} />
            <Stat label="Skipped (admin-edited)" value={report.skippedEdited} tone={report.skippedEdited ? "warn" : undefined} />
            <Stat label="Failed" value={report.failed.length} tone={report.failed.length ? "bad" : undefined} />
          </div>
          {report.autoUnpublished.length > 0 && (
            <div className="text-sm text-warning">
              <p className="font-medium">Taken off sale, because the new data does not pass the publish check:</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {report.autoUnpublished.map((u) => (
                  <li key={u.id}>
                    {u.label}: {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.warnings.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-warning">
              {report.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
          {report.failed.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-line">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Line</TableHead>
                    <TableHead className="w-40">Ref / id</TableHead>
                    <TableHead>Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.failed.map((f, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono text-xs">{f.line ?? "—"}</TableCell>
                      <TableCell className="font-mono text-xs">{f.ref ?? "—"}</TableCell>
                      <TableCell className="whitespace-normal text-sm text-danger">{f.error}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TableCard>
      )}
    </div>
  );
}
