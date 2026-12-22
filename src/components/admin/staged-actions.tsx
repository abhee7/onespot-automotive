"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Link2, Loader2, SkipForward, Copy } from "lucide-react";
import { toast } from "sonner";
import { importSelectedAction, resolveDuplicateAction } from "@/actions/admin/catalogue";
import { Button } from "@/components/ui/button";
import { runConfirmed } from "./reauth";

export function ImportButton({ stagedId, disabled, reason }: { stagedId: string; disabled?: boolean; reason?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const r = await runConfirmed(() => importSelectedAction([stagedId]));
      if (!r.ok) toast.error(r.error);
      else if (r.data.imported > 0) toast.success(`Imported as a DRAFT product (${r.data.variants} variants, ${r.data.images} images, ${r.data.fitment} fitment rows)`);
      else toast.error(r.data.errors[0]?.error ?? "Nothing was imported — this row is not importable in its current state.");
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="brand" size="sm" onClick={run} disabled={busy || disabled} title={disabled ? reason : undefined}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />} Import as draft
    </Button>
  );
}

export function DuplicateButtons({ stagedId, canLink }: { stagedId: string; canLink: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  async function run(action: "link" | "import_as_new" | "skip") {
    setBusy(action);
    try {
      const r = await runConfirmed(() => resolveDuplicateAction(stagedId, action));
      if (r.ok) toast.success(r.data.message);
      else toast.error(r.error);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={!!busy || !canLink} onClick={() => run("link")}>
        {busy === "link" ? <Loader2 className="animate-spin" /> : <Link2 />} Link to existing
      </Button>
      <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run("import_as_new")}>
        {busy === "import_as_new" ? <Loader2 className="animate-spin" /> : <Copy />} Import as new
      </Button>
      <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => run("skip")}>
        {busy === "skip" ? <Loader2 className="animate-spin" /> : <SkipForward />} Skip (archive)
      </Button>
    </div>
  );
}
