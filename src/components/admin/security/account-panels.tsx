"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2, LogOut, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { changePasswordAction } from "@/actions/admin/auth";
import { disableMfaAction, regenerateRecoveryCodesAction, revokeOtherSessionsAction, revokeSessionAction } from "@/actions/admin/security";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PASSWORD_HINT } from "@/lib/auth/password-policy";
import { passwordChangeSchema, type PasswordChangeInput } from "@/validations/security";
import { Pill } from "../common";
import { ConfirmDialog } from "../confirm-dialog";
import { Field, applyServerErrors } from "../form-bits";
import { runConfirmed } from "../reauth";
import { RecoveryCodes } from "../recovery-codes";
import { useServerAction } from "../use-server-action";

export function PasswordForm() {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PasswordChangeInput>({ resolver: zodResolver(passwordChangeSchema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await runConfirmed(() => changePasswordAction(values));
      if (res.ok) {
        toast.success("Password changed. Your other devices were signed out.");
        reset();
      } else {
        toast.error(res.error);
        applyServerErrors(setError, res.fieldErrors);
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    }
  });

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label="Current password" htmlFor="currentPassword" error={errors.currentPassword?.message}>
        <Input id="currentPassword" type="password" autoComplete="current-password" {...register("currentPassword")} aria-invalid={!!errors.currentPassword} />
      </Field>
      <Field label="New password" htmlFor="newPassword" error={errors.newPassword?.message} hint={PASSWORD_HINT}>
        <Input id="newPassword" type="password" autoComplete="new-password" {...register("newPassword")} aria-invalid={!!errors.newPassword} />
      </Field>
      <Field label="Repeat the new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" {...register("confirmPassword")} aria-invalid={!!errors.confirmPassword} />
      </Field>
      <p className="text-xs text-text-muted">Changing it signs you out on every other device.</p>
      <Button type="submit" variant="secondary" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />} Change password
      </Button>
    </form>
  );
}

export function TwoFactorCard({ enabledAt, codesLeft, canDisable }: { enabledAt: string | null; codesLeft: number; canDisable: boolean }) {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [ask, setAsk] = useState<"regenerate" | "disable" | null>(null);
  const [busy, setBusy] = useState(false);
  const { run, pending } = useServerAction();

  async function regenerate() {
    setBusy(true);
    try {
      const r = await runConfirmed(() => regenerateRecoveryCodesAction());
      setAsk(null);
      if (r.ok) setCodes(r.data.codes);
      else toast.error(r.error);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabledAt)
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm">
          <Pill tone="amber">Off</Pill> A password alone opens your account.
        </p>
        <Button asChild variant="brand" size="sm">
          <Link href="/admin/mfa-setup">
            <ShieldCheck /> Set up two-factor sign-in
          </Link>
        </Button>
      </div>
    );

  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <Pill tone="green">On</Pill> since {enabledAt}
      </p>
      <p className={codesLeft <= 3 ? "text-sm text-warning" : "text-sm text-text-muted"}>
        {codesLeft} of 10 recovery codes left.{codesLeft <= 3 && " Make new ones soon."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setAsk("regenerate")}>
          <KeyRound /> New recovery codes
        </Button>
        {canDisable ? (
          <Button variant="destructive" size="sm" onClick={() => setAsk("disable")}>
            <ShieldOff /> Switch off
          </Button>
        ) : (
          <p className="self-center text-xs text-text-muted">Your role must keep two-factor sign-in on.</p>
        )}
      </div>
      <p className="text-xs text-text-muted">
        {canDisable
          ? "New phone? Switch two-factor off here while you still have the old phone or a recovery code, then set it up again on the new one."
          : "New phone? Ask a Super Admin to reset your two-factor sign-in. At your next sign-in you set it up again on the new phone. Until then, a recovery code gets you in."}
      </p>

      <ConfirmDialog
        open={ask === "regenerate"}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Make new recovery codes?"
        description="Your current recovery codes stop working at once. You will see 10 new codes one time."
        confirmLabel="Make new codes"
        busy={busy}
        onConfirm={() => void regenerate()}
      />
      <ConfirmDialog
        open={ask === "disable"}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Switch off two-factor sign-in?"
        description="Your password alone will open your account again, your recovery codes are deleted and your other devices are signed out."
        confirmLabel="Switch off"
        danger
        busy={pending}
        onConfirm={() => run(() => disableMfaAction(), { success: "Two-factor sign-in is off", onSuccess: () => setAsk(null), onError: () => setAsk(null) })}
      />
      <Dialog open={!!codes} onOpenChange={() => undefined}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>New recovery codes</DialogTitle>
            <DialogDescription>Save these codes before closing.</DialogDescription>
          </DialogHeader>
          {codes && <RecoveryCodes codes={codes} doneLabel="Done" onDone={() => setCodes(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export type SessionRow = { id: string; device: string; ip: string; created: string; lastSeen: string; expires: string; current: boolean };

export function SessionsCard({ sessions }: { sessions: SessionRow[] }) {
  const [ask, setAsk] = useState<SessionRow | "others" | null>(null);
  const { run, pending } = useServerAction();
  const others = sessions.filter((s) => !s.current).length;
  const target = typeof ask === "object" ? ask : null;

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border rounded-md border border-line">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {s.device} {s.current && <Pill tone="green">This device</Pill>}
              </p>
              <p className="text-xs text-text-muted">
                IP {s.ip} · signed in {s.created} · last seen {s.lastSeen} · ends {s.expires}
              </p>
            </div>
            {!s.current && (
              <Button variant="ghost" size="sm" onClick={() => setAsk(s)}>
                <LogOut /> Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others > 0 && (
        <Button variant="outline" size="sm" onClick={() => setAsk("others")}>
          <LogOut /> Sign out all other devices ({others})
        </Button>
      )}
      <ConfirmDialog
        open={!!ask}
        onOpenChange={(o) => !o && setAsk(null)}
        title={target ? "Sign out this device?" : "Sign out all other devices?"}
        description={target ? `${target.device} (IP ${target.ip}) has to sign in again.` : `${others} other device(s) have to sign in again. This device stays signed in.`}
        confirmLabel="Sign out"
        busy={pending}
        onConfirm={() => {
          const done = { success: "Signed out", onSuccess: () => setAsk(null), onError: () => setAsk(null) };
          if (target) run(() => revokeSessionAction(target.id), done);
          else run(() => revokeOtherSessionsAction(), done);
        }}
      />
    </div>
  );
}
