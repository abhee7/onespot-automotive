"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, CloudUpload, FileJson, Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { importManifestAction, uploadImagesAction, type ManifestImportData, type UploadImagesData } from "@/actions/admin/powertronic-images";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmActionDialog } from "./images-actions";
import { uploadErrorLines } from "./images-ui";
import { runConfirmed } from "../reauth";

function Stat({ label, value, tone }: { label: string; value: number; tone?: "ok" | "warn" | "bad" }) {
  const color = tone === "ok" ? "text-success" : tone === "warn" ? "text-warning" : tone === "bad" ? "text-danger" : "";
  return (
    <div className="rounded-lg border border-line px-3 py-2">
      <p className="text-xs text-text-muted">{label}</p>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

/** ADMIN: upload every AUTHORIZED image to Cloudinary, after a confirm dialog. */
export function UploadAllAuthorisedButton({ count }: { count: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadImagesData | null>(null);

  function confirm() {
    setError(null);
    start(async () => {
      try {
        const r = await runConfirmed(() => uploadImagesAction("all"));
        if (!r.ok) {
          setError(r.error);
          toast.error(r.error);
          return;
        }
        setResult(r.data);
        const msg = `Uploaded ${r.data.uploaded} of ${r.data.attempted}${r.data.failed ? ` · ${r.data.failed} failed` : ""}`;
        if (r.data.failed) {
          toast.warning(msg);
          setError(`${msg}. ${uploadErrorLines(r.data.errors).join("; ")}`.trim());
        } else {
          toast.success(msg);
          setOpen(false);
        }
        router.refresh();
      } catch {
        setError("Something went wrong. Please try again.");
        toast.error("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <>
      <Button
        variant="brand"
        size="sm"
        disabled={count === 0 || pending}
        onClick={() => {
          setError(null);
          setResult(null);
          setOpen(true);
        }}
        title={count === 0 ? "No authorised images are waiting to be uploaded" : undefined}
      >
        {pending ? <Loader2 className="animate-spin" /> : <CloudUpload />} Upload all authorised ({count})
      </Button>
      {result && !open && (
        <span role="status" className="text-xs text-text-muted">
          Last run: {result.uploaded} uploaded, {result.failed} failed
        </span>
      )}
      <ConfirmActionDialog
        open={open}
        onOpenChange={setOpen}
        title={`Upload ${count} authorised image${count === 1 ? "" : "s"} to Cloudinary?`}
        description={
          <>
            <p>Each original is downloaded from the manufacturer&apos;s site and stored in Onespot&apos;s Cloudinary account. Images still pending permission are never uploaded.</p>
            <p>Uploaded images become public wherever their product&apos;s images are shown.</p>
          </>
        }
        confirmLabel="Upload all"
        pendingLabel="Uploading…"
        pending={pending}
        error={error}
        onConfirm={confirm}
      />
    </>
  );
}

/** ADMIN: check `data/powertronic-images.json` (dry run) and then confirm the import. */
export function ImportManifestButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<null | "check" | "import">(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ManifestImportData | null>(null);

  function run(dryRun: boolean) {
    setBusy(dryRun ? "check" : "import");
    setError(null);
    start(async () => {
      try {
        const r = await runConfirmed(() => importManifestAction(dryRun));
        if (!r.ok) {
          setError(r.error);
          if (!dryRun) toast.error(r.error);
          return;
        }
        setReport(r.data);
        if (!dryRun) {
          toast.success(`Manifest imported: ${r.data.created} new, ${r.data.updated} updated, ${r.data.skipped} skipped`);
          router.refresh();
        }
      } catch {
        setError("Something went wrong. Please try again.");
      } finally {
        setBusy(null);
      }
    });
  }

  function openDialog() {
    setReport(null);
    setError(null);
    setOpen(true);
    run(true);
  }

  const checked = report?.dryRun === true;
  const imported = report?.dryRun === false;
  const nothingToDo = checked && report.created === 0 && report.updated === 0;

  return (
    <>
      <Button variant="outline" size="sm" onClick={openDialog} disabled={pending}>
        <FileJson /> Import manifest
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import image manifest</DialogTitle>
            <DialogDescription>
              Reads <code className="font-mono text-xs">data/powertronic-images.json</code> on the server. New images are added as &ldquo;Image permission pending&rdquo; and are not public until they are authorised and uploaded.
            </DialogDescription>
          </DialogHeader>

          {busy === "check" && (
            <p role="status" className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Checking the manifest — nothing is written yet…
            </p>
          )}

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
            </p>
          )}

          {report && (
            <div className="space-y-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                {imported ? <CheckCircle2 className="size-4 text-success" /> : <ShieldCheck className="size-4 text-brand" />}
                {imported ? "Import complete." : "Check complete — nothing was written."}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Stat label={checked ? "Would create" : "Created"} value={report.created} tone={report.created ? "ok" : undefined} />
                <Stat label={checked ? "Would update" : "Updated"} value={report.updated} tone={report.updated ? "ok" : undefined} />
                <Stat label="Skipped" value={report.skipped} tone={report.skipped ? "warn" : undefined} />
              </div>
              {report.warnings.length > 0 && (
                <ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-warning">
                  {report.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              {nothingToDo && <p className="text-sm text-text-muted">Everything in the manifest is already imported.</p>}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              {imported ? "Close" : "Cancel"}
            </Button>
            {!imported && !checked && !pending && (
              <Button type="button" variant="outline" onClick={() => run(true)}>
                <ShieldCheck /> Check again
              </Button>
            )}
            {!imported && (
              <Button type="button" variant="brand" disabled={!checked || nothingToDo || pending} onClick={() => run(false)}>
                {busy === "import" && <Loader2 className="animate-spin" />} {busy === "import" ? "Importing…" : "Confirm import"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
