"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { verifyMfaAction } from "@/actions/admin/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CODE_INPUT, FormError } from "./auth-card";
import { Field } from "./form-bits";

export function VerifyForm({ next }: { next: string }) {
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      try {
        const r = await verifyMfaAction({ code, next });
        if (!r.ok) {
          setError(r.fieldErrors?._?.[0] ?? r.error);
          setCode("");
        }
      } catch (err) {
        unstable_rethrow(err); // success redirects
        setError("Could not check the code. Please try again.");
      }
    });
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      <Field label={recovery ? "Recovery code" : "6-digit code"} htmlFor="code" hint={recovery ? "Each recovery code works once." : "Open your authenticator app and enter the code for Onespot."}>
        <Input
          key={recovery ? "recovery" : "totp"}
          id="code"
          autoFocus
          required
          {...CODE_INPUT}
          {...(recovery && { inputMode: "text", autoComplete: "off" })}
          className="h-11 text-center font-mono text-lg tracking-widest md:text-lg"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" variant="brand" size="lg" className="w-full" disabled={pending || code.trim().length < 6}>
        {pending && <Loader2 className="animate-spin" />} Continue
      </Button>
      <button
        type="button"
        className="block w-full text-center text-sm text-brand hover:underline"
        onClick={() => {
          setRecovery((v) => !v);
          setCode("");
          setError(null);
        }}
      >
        {recovery ? "Use the authenticator app" : "Use a recovery code"}
      </button>
    </form>
  );
}
