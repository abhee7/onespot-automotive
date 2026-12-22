"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Copy, Loader2 } from "lucide-react";
import { enableMfaAction } from "@/actions/admin/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CODE_INPUT, FormError } from "./auth-card";
import { Field } from "./form-bits";
import { RecoveryCodes, copyText } from "./recovery-codes";

export function MfaSetupForm({ setup, required }: { setup: { secret: string; qr: string } | null; required: boolean }) {
  const router = useRouter();
  const [initial] = useState(setup); // the page re-renders without it once two-factor is on
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!initial) router.replace("/admin");
  }, [initial, router]);

  if (!initial) return <p className="text-sm text-text-muted">Two-factor sign-in is already on. Opening the admin…</p>;
  if (codes) return <RecoveryCodes codes={codes} onDone={() => router.replace("/admin")} />;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      try {
        const r = await enableMfaAction(code);
        if (r.ok) setCodes(r.data.codes);
        else {
          setError(r.fieldErrors?._?.[0] ?? r.error);
          setCode("");
        }
      } catch (err) {
        unstable_rethrow(err);
        setError("Could not check the code. Please try again.");
      }
    });
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-text-muted">
        {required ? "Your role needs a second step at sign-in. " : "Add a second step at sign-in. "}
        Scan the code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password or similar), then enter the 6 digits it shows.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL made on the server */}
      <img src={initial.qr} alt="QR code for your authenticator app" width={208} height={208} className="mx-auto rounded-md bg-white p-1" />
      <div className="text-xs text-text-muted">
        <p>Cannot scan? Enter this key in the app:</p>
        <p className="mt-1 flex items-center gap-2">
          <code className="min-w-0 break-all rounded-sm bg-surface-2 px-2 py-1 font-mono text-foreground">{initial.secret.replace(/(.{4})(?=.)/g, "$1 ")}</code>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Copy key" onClick={() => void copyText(initial.secret)}>
            <Copy />
          </Button>
        </p>
      </div>
      <Field label="6-digit code" htmlFor="code">
        <Input id="code" required {...CODE_INPUT} className="h-11 text-center font-mono text-lg tracking-widest md:text-lg" value={code} onChange={(e) => setCode(e.target.value)} />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" variant="brand" size="lg" className="w-full" disabled={pending || code.trim().length < 6}>
        {pending && <Loader2 className="animate-spin" />} Switch on
      </Button>
    </form>
  );
}
