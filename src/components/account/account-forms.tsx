"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm, type FieldValues, type Path, type UseFormSetError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import type { z } from "zod";
import { createAccountAction, forgotAccountPasswordAction, setAccountPasswordAction, signInAction } from "@/actions/account";
import { Field, describedBy, inputClass } from "@/components/contact/field";
import { formErrorBox, formPanel, formStyle } from "@/components/contact/form-style";
import { focusOnMount } from "@/components/shared/focus-on-mount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHydrated } from "@/hooks/use-hydrated";
import { PASSWORD_HINT } from "@/lib/auth/password-policy";
import { cn } from "@/lib/utils";
import { createAccountSchema, forgotSchema, readLinkHash, setPasswordSchema, signInSchema } from "@/validations/account";
import type { ActionResult } from "@/types";

const FAILED = "Something went wrong. Please check your connection and try again.";
const link = "text-white underline underline-offset-4 transition-colors hover:text-brand";
const panel = cn(formPanel, formStyle, "space-y-5");

/** Runs an action and shows what it answers. */
function useSubmit<V extends FieldValues>(setError: UseFormSetError<V>) {
  const [pending, start] = useTransition();
  const [error, setFormError] = useState<string | null>(null);
  function run<T>(call: () => Promise<ActionResult<T>>, done: (r: Extract<ActionResult<T>, { ok: true }>) => void) {
    start(async () => {
      setFormError(null);
      try {
        const r = await call();
        if (r.ok) return done(r as Extract<ActionResult<T>, { ok: true }>);
        setFormError(r.error);
        for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v?.[0]) setError(k as Path<V>, { message: v[0] });
      } catch {
        setFormError(FAILED);
      }
    });
  }
  return { pending, error, run };
}

function FormError({ children }: { children: string | null }) {
  return (
    <div aria-live="polite">
      {children && (
        <p role="alert" className={formErrorBox}>
          {children}
        </p>
      )}
    </div>
  );
}

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" variant="brand" size="xl" className="w-full" disabled={pending}>
      {pending && <Loader2 className="animate-spin" data-icon="inline-start" />}
      {children}
    </Button>
  );
}

/** Hidden from people, so only bots fill it. */
function Honeypot({ id, ...props }: React.ComponentProps<"input"> & { id: string }) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
      <label htmlFor={id}>Website</label>
      <input id={id} tabIndex={-1} autoComplete="off" {...props} />
    </div>
  );
}

function CheckEmail({ email, children }: { email: string; children: React.ReactNode }) {
  return (
    <div className={panel} role="status">
      <MailCheck className="size-9 text-brand" strokeWidth={1.75} aria-hidden="true" />
      <h2 ref={focusOnMount} tabIndex={-1} className="type-h3 outline-none">
        Check your email
      </h2>
      <p className="text-base leading-relaxed text-text-muted">
        {children} <span className="break-all text-white">{email}</span>. Open the link in it to choose your password.
      </p>
      <p className="text-[0.9375rem] leading-relaxed text-text-muted">Nothing after a few minutes? Look in your spam folder, and check that the address is right.</p>
    </div>
  );
}

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  type V = z.input<typeof signInSchema>;
  const { register, handleSubmit, setError, formState } = useForm<V>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const { pending, error, run } = useSubmit<V>(setError);
  const e = formState.errors;
  return (
    // method="post": a password typed before the page is ready must never end up in the address bar
    <form
      method="post"
      noValidate
      aria-busy={pending}
      className={panel}
      onSubmit={handleSubmit((v) =>
        run(
          () => signInAction(v, next),
          (r) => {
            router.replace(r.data.next);
            router.refresh();
          },
        ),
      )}
    >
      <Field id="ac-email" label="Email" required error={e.email?.message}>
        <Input id="ac-email" type="email" autoComplete="username" className={inputClass} aria-invalid={!!e.email} aria-describedby={describedBy("ac-email", e.email?.message)} {...register("email")} />
      </Field>
      <Field id="ac-password" label="Password" required error={e.password?.message}>
        <Input
          id="ac-password"
          type="password"
          autoComplete="current-password"
          className={inputClass}
          aria-invalid={!!e.password}
          aria-describedby={describedBy("ac-password", e.password?.message)}
          {...register("password")}
        />
      </Field>
      <FormError>{error}</FormError>
      <Submit pending={pending}>Sign in</Submit>
      <p className="flex flex-wrap justify-between gap-x-6 gap-y-3 pt-1 text-[0.9375rem]">
        <Link href="/account/forgot" className={link}>
          Forgot password
        </Link>
        <Link href="/account/create" className={link}>
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function CreateAccountForm() {
  type V = z.input<typeof createAccountSchema>;
  const { register, handleSubmit, setError, formState } = useForm<V>({ resolver: zodResolver(createAccountSchema), defaultValues: { name: "", email: "", website: "" } });
  const { pending, error, run } = useSubmit<V>(setError);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const e = formState.errors;
  if (sentTo) return <CheckEmail email={sentTo}>We sent a link to</CheckEmail>;
  return (
    <form method="post" noValidate aria-busy={pending} className={panel} onSubmit={handleSubmit((v) => run(() => createAccountAction(v), () => setSentTo(v.email)))}>
      <Field id="ac-name" label="Full name" required error={e.name?.message}>
        <Input id="ac-name" autoComplete="name" className={inputClass} aria-invalid={!!e.name} aria-describedby={describedBy("ac-name", e.name?.message)} {...register("name")} />
      </Field>
      <Field id="ac-email" label="Email" required error={e.email?.message} hint="Ordered before? Use the same email to see those orders too.">
        <Input id="ac-email" type="email" autoComplete="email" className={inputClass} aria-invalid={!!e.email} aria-describedby={describedBy("ac-email", e.email?.message, "x")} {...register("email")} />
      </Field>
      <Honeypot id="ac-website" {...register("website")} />
      <FormError>{error}</FormError>
      <Submit pending={pending}>Email me a link</Submit>
      <p className="text-[0.9375rem] leading-relaxed text-text-muted">
        We store your name and email to run your account. Read our{" "}
        <Link href="/privacy" className={link}>
          privacy policy
        </Link>
        .
      </p>
      <p className="text-[0.9375rem]">
        <Link href="/account/sign-in" className={link}>
          I already have an account
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  type V = z.input<typeof forgotSchema>;
  const { register, handleSubmit, setError, formState } = useForm<V>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "", website: "" } });
  const { pending, error, run } = useSubmit<V>(setError);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const e = formState.errors;
  if (sentTo) return <CheckEmail email={sentTo}>If there is an account with this address, we sent a link to</CheckEmail>;
  return (
    <form method="post" noValidate aria-busy={pending} className={panel} onSubmit={handleSubmit((v) => run(() => forgotAccountPasswordAction(v), () => setSentTo(v.email)))}>
      <Field id="ac-email" label="Email" required error={e.email?.message}>
        <Input id="ac-email" type="email" autoComplete="email" className={inputClass} aria-invalid={!!e.email} aria-describedby={describedBy("ac-email", e.email?.message)} {...register("email")} />
      </Field>
      <Honeypot id="ac-website" {...register("website")} />
      <FormError>{error}</FormError>
      <Submit pending={pending}>Email me a link</Submit>
      <p className="text-[0.9375rem]">
        <Link href="/account/sign-in" className={link}>
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function SetPasswordForm() {
  return useHydrated() ? <SetPassword /> : <p className="text-base text-text-muted">Checking the link…</p>;
}

/**
 * The one-time code sits after the # so it never reaches a server log, and it is used only when the form is sent, so mail
 * programs that open links in advance cannot use it up. It is taken out of the address bar and kept in memory only.
 */
function SetPassword() {
  const router = useRouter();
  const [found] = useState(() => readLinkHash(window.location.hash));
  type V = z.input<typeof setPasswordSchema>;
  const { register, handleSubmit, setError, formState } = useForm<V>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { type: found?.type ?? "email", token: found?.token ?? "", password: "", confirm: "" },
  });
  const { pending, error, run } = useSubmit<V>(setError);
  const e = formState.errors;

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);

  if (!found)
    return (
      <div className={panel}>
        <p className="text-base leading-relaxed text-text-muted">This page needs the full link from our email. Open the link again, or ask for a new one.</p>
        <Button asChild variant="brand" size="xl" className="w-full">
          <Link href="/account/forgot">Get a new link</Link>
        </Button>
      </div>
    );

  return (
    <form
      method="post"
      noValidate
      aria-busy={pending}
      className={panel}
      onSubmit={handleSubmit((v) =>
        run(
          () => setAccountPasswordAction(v),
          () => {
            router.replace("/account");
            router.refresh();
          },
        ),
      )}
    >
      <Field id="ac-new" label="Password" required error={e.password?.message} hint={PASSWORD_HINT}>
        <Input id="ac-new" type="password" autoComplete="new-password" className={inputClass} aria-invalid={!!e.password} aria-describedby={describedBy("ac-new", e.password?.message, "x")} {...register("password")} />
      </Field>
      <Field id="ac-confirm" label="Repeat the password" required error={e.confirm?.message}>
        <Input
          id="ac-confirm"
          type="password"
          autoComplete="new-password"
          className={inputClass}
          aria-invalid={!!e.confirm}
          aria-describedby={describedBy("ac-confirm", e.confirm?.message)}
          {...register("confirm")}
        />
      </Field>
      <FormError>{error}</FormError>
      <Submit pending={pending}>Save password and sign in</Submit>
      {error && (
        <p className="text-[0.9375rem]">
          <Link href="/account/forgot" className={link}>
            Get a new link
          </Link>
        </p>
      )}
    </form>
  );
}
