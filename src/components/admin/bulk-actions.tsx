"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type BulkOutcome = { ok: number; failed: number; summary: string; details?: string[]; batchId?: string; error?: string };

export type BulkActionDef = {
  key: string;
  label: string;
  icon?: React.ReactNode;
  confirmTitle: string;
  confirmBody: string;
  disabled?: boolean;
  /** Tooltip shown on a disabled button. */
  disabledReason?: string;
  variant?: "default" | "outline" | "brand" | "destructive" | "secondary";
  run: () => Promise<BulkOutcome>;
};

export function ProgressBar({ running, ok = 0, failed = 0, label }: { running: boolean; ok?: number; failed?: number; label?: string }) {
  const total = ok + failed;
  return (
    <div className="space-y-1" role="progressbar" aria-label={label ?? "Progress"} aria-busy={running}>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-surface-2">
        {running ? (
          <div className="absolute inset-y-0 w-1/3 animate-[bulk-slide_1.1s_ease-in-out_infinite] rounded-full bg-brand motion-reduce:animate-none" />
        ) : (
          <>
            <div className="absolute inset-y-0 left-0 bg-success" style={{ width: total ? `${(ok / total) * 100}%` : "100%" }} />
            <div className="absolute inset-y-0 bg-danger" style={{ left: total ? `${(ok / total) * 100}%` : "100%", width: total ? `${(failed / total) * 100}%` : "0%" }} />
          </>
        )}
      </div>
      <style>{`@keyframes bulk-slide{0%{left:-35%}100%{left:100%}}`}</style>
    </div>
  );
}

/** Row of bulk action buttons. Each asks for confirmation, shows a progress bar while running, then the result counts. */
export function BulkActions({ actions, selected, noSelectionHint = "Select rows to enable bulk actions" }: { actions: BulkActionDef[]; selected: number; noSelectionHint?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<BulkActionDef | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<(BulkOutcome & { label: string }) | null>(null);

  async function go(def: BulkActionDef) {
    setPending(null);
    setRunning(def.label);
    setOutcome(null);
    try {
      const r = await def.run();
      setOutcome({ ...r, label: def.label });
      if (r.error) toast.error(r.error);
      else if (r.failed > 0) toast.warning(r.summary);
      else toast.success(r.summary);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setRunning(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {actions.map((a) => {
          const off = !!running || !!a.disabled;
          const btn = (
            <Button type="button" size="sm" variant={a.variant ?? "outline"} disabled={off} onClick={() => setPending(a)}>
              {a.icon} {a.label}
            </Button>
          );
          return a.disabled && a.disabledReason ? (
            <Tooltip key={a.key}>
              <TooltipTrigger asChild>
                <span tabIndex={0}>{btn}</span>
              </TooltipTrigger>
              <TooltipContent>{a.disabledReason}</TooltipContent>
            </Tooltip>
          ) : (
            <span key={a.key}>{btn}</span>
          );
        })}
        <span className="text-xs text-text-muted">{selected > 0 ? `${selected} selected` : noSelectionHint}</span>
      </div>

      {(running || outcome) && (
        <div className="space-y-2 rounded-lg border border-line bg-surface-2/40 p-3 text-sm" aria-live="polite">
          {running ? (
            <>
              <p className="flex items-center gap-2 font-medium">
                <Loader2 className="size-4 animate-spin" /> {running}… please keep this page open
              </p>
              <ProgressBar running label={running} />
            </>
          ) : (
            outcome && (
              <>
                <p className={cn("flex items-center gap-2 font-medium", outcome.error || outcome.failed > 0 ? "text-warning" : "text-success")}>
                  {outcome.error ? <XCircle className="size-4" /> : <CheckCircle2 className="size-4" />}
                  {outcome.label}: {outcome.error ?? outcome.summary}
                </p>
                {!outcome.error && <ProgressBar running={false} ok={outcome.ok} failed={outcome.failed} label="Result" />}
                {outcome.details && outcome.details.length > 0 && (
                  <ul className="list-disc space-y-0.5 pl-5 text-xs text-text-muted">
                    {outcome.details.slice(0, 8).map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                    {outcome.details.length > 8 && <li>…and {outcome.details.length - 8} more</li>}
                  </ul>
                )}
                {outcome.batchId && (
                  <Link href={`/admin/catalogue?view=log&batch=${outcome.batchId}`} className="text-xs text-brand hover:underline">
                    View this batch in the activity log
                  </Link>
                )}
              </>
            )
          )}
        </div>
      )}

      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{pending?.confirmBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant={pending?.variant === "destructive" ? "destructive" : "brand"} onClick={() => pending && go(pending)}>
              {pending?.label}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
