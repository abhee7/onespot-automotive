"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Download, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { syncAction, updateAuthorizationAction } from "@/actions/admin/catalogue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ProgressBar } from "./bulk-actions";

export function SyncAndExport({ status }: { status?: string }) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const qs = status ? `&status=${status}` : "";

  async function sync() {
    setSyncing(true);
    setResult(null);
    try {
      const r = await syncAction();
      if (r.ok) {
        const d = r.data;
        const msg = `Synced ${d.total} products: ${d.created} new, ${d.updated} updated, ${d.conflicts} conflicts, ${d.duplicates} possible duplicates, ${d.invalid} invalid`;
        setResult(msg);
        toast.success(msg);
      } else toast.error(r.error);
    } catch {
      toast.error("Sync failed. Please try again.");
    } finally {
      setSyncing(false);
      router.refresh();
    }
  }

  return (
    <>
      <Button size="sm" variant="brand" onClick={sync} disabled={syncing}>
        {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sync from extract
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline">
            <Download /> Export <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{status ? "Current tab" : "All staged rows"}</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href={`/api/admin/catalogue/export?format=csv${qs}`}>Staged rows (CSV)</a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`/api/admin/catalogue/export?format=json${qs}`}>Staged rows (JSON)</a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Products (source vs Onespot pricing)</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href="/api/admin/catalogue/export?format=csv&scope=products">Products export (CSV)</a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href="/api/admin/catalogue/export?format=json&scope=products">Products export (JSON)</a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {(syncing || result) && (
        <div className="w-full basis-full space-y-1 rounded-lg bg-card/70 p-2 text-xs" aria-live="polite">
          <ProgressBar running={syncing} ok={1} label="Sync progress" />
          <p className="text-text-muted">{syncing ? "Syncing from the extract file…" : result}</p>
        </div>
      )}
    </>
  );
}

export function AuthorizationDialog({ imagesAuthorized, descriptionsAuthorized, note }: { imagesAuthorized: boolean; descriptionsAuthorized: boolean; note: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [imgs, setImgs] = useState(imagesAuthorized);
  const [desc, setDesc] = useState(descriptionsAuthorized);
  const [text, setText] = useState(note);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const r = await updateAuthorizationAction({ imagesAuthorized: imgs, descriptionsAuthorized: desc, note: text.trim() || null });
      if (r.ok) {
        toast.success(r.data.message);
        setOpen(false);
        router.refresh();
      } else toast.error(r.error);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setImgs(imagesAuthorized);
          setDesc(descriptionsAuthorized);
          setText(note);
          setOpen(true);
        }}
      >
        <ShieldCheck /> Edit authorisation
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Source authorisation</DialogTitle>
            <DialogDescription>Record whether Onespot has the rights to copy this source&apos;s images and descriptions. Only turn these on once written permission exists; every change is logged.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm">
              <span>
                Images authorised <span className="block text-xs text-text-muted">Allows copying source images to Onespot storage</span>
              </span>
              <Switch checked={imgs} onCheckedChange={setImgs} aria-label="Images authorised" />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-sm border border-line px-3 py-2 text-sm">
              <span>
                Descriptions authorised <span className="block text-xs text-text-muted">Allows using source descriptions as Onespot copy</span>
              </span>
              <Switch checked={desc} onCheckedChange={setDesc} aria-label="Descriptions authorised" />
            </label>
            <div className="space-y-1.5">
              <label htmlFor="auth-note" className="text-xs font-medium text-text-muted">
                Note (how and when permission was given — no secrets)
              </label>
              <Textarea id="auth-note" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="brand" onClick={save} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
