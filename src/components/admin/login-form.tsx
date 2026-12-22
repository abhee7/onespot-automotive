"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { loginAction } from "@/actions/admin/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loginSchema, type LoginInput } from "@/validations/security";
import { FormError } from "./auth-card";
import { Field } from "./form-bits";

export function LoginForm({ next }: { next?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "", next } });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    start(async () => {
      try {
        const res = await loginAction({ ...values, next });
        if (!res.ok) setError(res.error); // success redirects on the server
      } catch (e) {
        unstable_rethrow(e);
        setError("Could not sign in. Please try again.");
      }
    });
  });

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="username" autoFocus {...register("email")} aria-invalid={!!errors.email} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" {...register("password")} aria-invalid={!!errors.password} />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" variant="brand" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Sign in
      </Button>
      <p className="text-center text-sm">
        <Link href="/admin/forgot" className="text-brand hover:underline">
          Forgot password?
        </Link>
      </p>
    </form>
  );
}
