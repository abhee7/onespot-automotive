"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { confirmIdentityAction } from "@/actions/admin/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CODE_INPUT } from "./auth-card";
import { Field } from "./form-bits";

// High-risk actions answer { ok: false, reauth: true } when the person has not proved who they are in the last minutes.
// runConfirmed() then asks once for the authenticator code (or the password), and repeats the action once.

type Ask = () => Promise<boolean>;
let ask: Ask | null = null;
let open: Promise<boolean> | null = null;

export function needsConfirmation(r: unknown): boolean {
  return typeof r === "object" && r !== null && (r as { ok?: unknown }).ok === false && (r as { reauth?: unknown }).reauth === true;
}

/** Runs a server action; when it asks for confirmation, asks the person and runs it one more time. Usable outside components. */
export async function runConfirmed<R>(fn: () => Promise<R>): Promise<R> {
  const first = await fn();
  if (!needsConfirmation(first) || !ask) return first;
  // several actions at once share one dialog
  open ??= ask().finally(() => (open = null));
  return (await open) ? fn() : first;
}

export const useConfirmedAction = () => runConfirmed;

/** Mounted once in the admin panel layout. */
export function ReauthProvider({ hasMfa }: { hasMfa: boolean }) {
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    ask = () =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve;
        setValue("");
        setError(null);
        setVisible(true);
      });
    return () => {
      ask = null;
    };
  }, []);

  function finish(ok: boolean) {
    setVisible(false);
    setValue("");
    resolver.current?.(ok);
    resolver.current = null;
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await confirmIdentityAction(value);
      if (r.ok) finish(true);
      else {
        setError(r.fieldErrors?._?.[0] ?? r.error);
        setValue("");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={visible} onOpenChange={(o) => !o && !busy && finish(false)}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={confirm} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-brand" /> Confirm it is you
            </DialogTitle>
            <DialogDescription>
              {hasMfa ? "This change needs a fresh code from your authenticator app. A recovery code also works." : "This change needs your password once more."} It is asked again after 10 minutes.
            </DialogDescription>
          </DialogHeader>
          <Field label={hasMfa ? "Authenticator code" : "Password"} htmlFor="reauth-value" error={error ?? undefined}>
            {hasMfa ? (
              <Input id="reauth-value" autoFocus {...CODE_INPUT} className="text-center font-mono tracking-widest" value={value} onChange={(e) => setValue(e.target.value)} />
            ) : (
              <Input id="reauth-value" type="password" autoComplete="current-password" autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
            )}
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => finish(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={busy || !value.trim()}>
              {busy && <Loader2 className="animate-spin" />} Confirm
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
