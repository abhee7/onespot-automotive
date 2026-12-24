"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { requestPasswordResetAction } from "@/actions/admin/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormError } from "./auth-card";
import { Field } from "./form-bits";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldError(undefined);
    start(async () => {
      try {
        const r = await requestPasswordResetAction({ email });
        if (r.ok) setSent(true);
        else if (r.fieldErrors?.email) setFieldError(r.fieldErrors.email[0]);
        else setError(r.error);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  // The same words whether or not the email has an account.
  if (sent)
    return (
      <p role="status" className="text-sm">
        If this email belongs to an administrator, a link is on its way. Use it soon, because it stops working. No email? Check spam, or ask a Super Admin for a password link.
      </p>
    );

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      <Field label="Email" htmlFor="email" error={fieldError} hint="We will send a link to set a new password.">
        <Input id="email" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!fieldError} />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" variant="brand" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Send link
      </Button>
    </form>
  );
}
