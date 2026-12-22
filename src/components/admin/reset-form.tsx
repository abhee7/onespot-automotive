"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { resetPasswordAction } from "@/actions/admin/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHydrated } from "@/hooks/use-hydrated";
import { PASSWORD_HINT } from "@/lib/auth/password-policy";
import { resetPasswordSchema, type ResetPasswordInput } from "@/validations/security";
import { FormError } from "./auth-card";
import { Field, applyServerErrors } from "./form-bits";

export function ResetForm() {
  return useHydrated() ? <Inner /> : <p className="text-sm text-text-muted">Checking the link…</p>;
}

/** The token sits after the # so it never reaches a server log. It is taken out of the address bar and kept in memory only. */
function Inner() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, newPassword: "", confirmPassword: "" } });

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);

  if (done)
    return (
      <div className="space-y-4" role="status">
        <p className="text-sm">Your new password is set. All devices were signed out.</p>
        <Button asChild variant="brand" size="lg" className="w-full">
          <Link href="/admin/login">Sign in</Link>
        </Button>
      </div>
    );
  if (token.length < 20)
    return <p className="text-sm text-text-muted">This page needs the full link you were given. Open the link again, or ask a Super Admin for a new one.</p>;

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      const r = await resetPasswordAction({ ...values, token });
      if (r.ok) return setDone(true);
      setError(r.error);
      applyServerErrors(setFieldError, r.fieldErrors);
    } catch {
      setError("Something went wrong. Please try again.");
    }
  });

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      <Field label="New password" htmlFor="new-password" hint={PASSWORD_HINT} error={errors.newPassword?.message}>
        <Input id="new-password" type="password" autoComplete="new-password" autoFocus {...register("newPassword")} aria-invalid={!!errors.newPassword} />
      </Field>
      <Field label="Repeat the new password" htmlFor="confirm-password" error={errors.confirmPassword?.message}>
        <Input id="confirm-password" type="password" autoComplete="new-password" {...register("confirmPassword")} aria-invalid={!!errors.confirmPassword} />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" variant="brand" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />} Set password
      </Button>
    </form>
  );
}
