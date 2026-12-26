"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, KeyRound, Link2, Loader2, LogOut, MoreHorizontal, Power, ShieldOff, UserCog, UserPlus } from "lucide-react";
import { toast } from "sonner";
import type { AdminResult } from "@/actions/admin/result";
import { changeRoleAction, createAdminUserAction, createResetLinkAction, resetUserMfaAction, setUserActiveAction, signOutUserAction } from "@/actions/admin/security";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ADMIN_ROLES, ROLE_LABELS, mfaRequired, type AdminRole } from "@/lib/auth/permissions";
import { EmptyRow, Pill, TableCard } from "../common";
import { ConfirmDialog } from "../confirm-dialog";
import { Field } from "../form-bits";
import { runConfirmed } from "../reauth";
import { copyText } from "../recovery-codes";

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  mfa: boolean;
  lastLogin: string | null;
  created: string;
  activeSessions: number;
};

type Pending =
  | { kind: "role"; user: AdminUserRow; role: AdminRole }
  | { kind: "active"; user: AdminUserRow }
  | { kind: "mfa"; user: AdminUserRow }
  | { kind: "signout"; user: AdminUserRow }
  | { kind: "link"; user: AdminUserRow };

const SUPER = "SUPER_ADMIN";

function LinkDialog({ link, onClose, invite }: { link: string | null; onClose: () => void; invite: boolean }) {
  return (
    <Dialog open={!!link} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{invite ? "Account created" : "Password link created"}</DialogTitle>
          <DialogDescription>
            This link is shown only now. It works once and expires in {invite ? "24 hours" : "2 hours"}. Send it privately, for example in a direct message, never in a group or email thread others can read.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly value={link ?? ""} aria-label="One-time link" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
          <Button type="button" variant="outline" onClick={() => link && void copyText(link)}>
            <Copy /> Copy
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" variant="brand" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddAdminDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (link: string) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("STAFF");
  const [confirmSuper, setConfirmSuper] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});

  function close() {
    setName("");
    setEmail("");
    setRole("STAFF");
    setErrors({});
    onOpenChange(false);
  }

  async function create() {
    setConfirmSuper(false);
    setBusy(true);
    setErrors({});
    try {
      const r = await runConfirmed(() => createAdminUserAction({ name, email, role }));
      if (r.ok) {
        close();
        onCreated(window.location.origin + r.data.link);
      } else {
        toast.error(r.error);
        setErrors(r.fieldErrors ?? {});
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : !busy && close())}>
        <DialogContent className="sm:max-w-md">
          <form
            noValidate
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (role === SUPER) setConfirmSuper(true);
              else void create();
            }}
          >
            <DialogHeader>
              <DialogTitle>Add administrator</DialogTitle>
              <DialogDescription>You get a one-time link for them to set their own password. Choose the narrowest role that fits.</DialogDescription>
            </DialogHeader>
            <Field label="Name" htmlFor="new-name" required error={errors.name?.[0]}>
              <Input id="new-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
            </Field>
            <Field label="Email" htmlFor="new-email" required error={errors.email?.[0]}>
              <Input id="new-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} />
            </Field>
            <Field label="Role" required error={errors.role?.[0]}>
              <Select value={role} onValueChange={(v) => setRole(v as AdminRole)}>
                <SelectTrigger className="w-full" aria-label="Role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ADMIN_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={close} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" variant="brand" disabled={busy || name.trim().length < 2 || !email.trim()}>
                {busy && <Loader2 className="animate-spin" />} Create account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmSuper}
        onOpenChange={setConfirmSuper}
        title="Create a Super Admin?"
        description="A Super Admin can manage every administrator, change roles and read the audit log."
        typeToConfirm={email}
        typeLabel={`Type ${email.trim() || "their email"} to confirm`}
        confirmLabel="Create Super Admin"
        danger
        busy={busy}
        onConfirm={() => void create()}
      />
    </>
  );
}

function describe(p: Pending): { title: string; body: string; label: string; danger?: boolean; typeEmail?: boolean } {
  const who = `${p.user.name} (${p.user.email})`;
  switch (p.kind) {
    case "role": {
      const superChange = p.role === SUPER || p.user.role === SUPER;
      return {
        title: `Change role to ${ROLE_LABELS[p.role]}?`,
        body: `${who} changes from ${ROLE_LABELS[p.user.role]} to ${ROLE_LABELS[p.role]} and is signed out everywhere. ${p.role === SUPER ? "A Super Admin can manage every administrator and read the audit log." : ""}`,
        label: "Change role",
        danger: superChange,
        typeEmail: superChange,
      };
    }
    case "active":
      return p.user.isActive
        ? { title: "Disable this account?", body: `${who} is signed out everywhere and cannot sign in until the account is enabled again. Unused password links stop working.`, label: "Disable", danger: true, typeEmail: p.user.role === SUPER }
        : { title: "Enable this account?", body: `${who} can sign in again with their password.`, label: "Enable" };
    case "mfa":
      return { title: "Reset two-factor sign-in?", body: `For someone who lost their phone and recovery codes. ${who} is signed out everywhere. ${mfaRequired(p.user.role) ? "They must set up a new authenticator at the next sign-in." : "Until they set up a new authenticator, their password alone opens the account."}`, label: "Reset two-factor", danger: true };
    case "signout":
      return { title: "Sign out everywhere?", body: `${who} is signed out on every device and has to sign in again.`, label: "Sign out everywhere" };
    case "link":
      return { title: "Create a password link?", body: `You get a one-time link for ${who} to set a new password. It expires in 2 hours. Older unused links stop working. Their current password keeps working until they use it.`, label: "Create link" };
  }
}

export function UsersManager({ rows, selfId }: { rows: AdminUserRow[]; selfId: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ url: string; invite: boolean } | null>(null);
  const [roleFor, setRoleFor] = useState<AdminUserRow | null>(null);
  const [newRole, setNewRole] = useState<AdminRole>("STAFF");

  async function go(p: Pending) {
    setBusy(true);
    try {
      const call = (): Promise<AdminResult<{ link: string }> | AdminResult> => {
        switch (p.kind) {
          case "role":
            return changeRoleAction({ userId: p.user.id, role: p.role });
          case "active":
            return setUserActiveAction({ userId: p.user.id, active: !p.user.isActive });
          case "mfa":
            return resetUserMfaAction(p.user.id);
          case "signout":
            return signOutUserAction(p.user.id);
          case "link":
            return createResetLinkAction(p.user.id);
        }
      };
      const r = await runConfirmed(call);
      setPending(null);
      if (!r.ok) return void toast.error(r.error);
      if ("data" in r && r.data) setLink({ url: window.location.origin + r.data.link, invite: false });
      else toast.success("Done");
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const d = pending && describe(pending);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="brand" onClick={() => setAdding(true)}>
          <UserPlus /> Add administrator
        </Button>
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Two-factor</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead className="text-right">Manage</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow colSpan={6} message="No administrators." />}
            {rows.map((u) => {
              const self = u.id === selfId;
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium">
                      {u.name} {self && <span className="text-xs font-normal text-text-muted">(you)</span>}
                    </p>
                    <p className="text-xs text-text-muted">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    <Pill tone={u.role === SUPER ? "violet" : "gray"}>{ROLE_LABELS[u.role]}</Pill>
                  </TableCell>
                  <TableCell>
                    <Pill tone={u.isActive ? "green" : "red"}>{u.isActive ? "Active" : "Disabled"}</Pill>
                    {u.activeSessions > 0 && <p className="mt-1 text-xs text-text-muted">{u.activeSessions} signed-in device(s)</p>}
                  </TableCell>
                  <TableCell>
                    <Pill tone={u.mfa ? "green" : "amber"}>{u.mfa ? "On" : "Off"}</Pill>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-text-muted">{u.lastLogin ?? "Never"}</TableCell>
                  <TableCell className="text-right">
                    {self ? (
                      <span className="text-xs text-text-muted">Another Super Admin can change your account</span>
                    ) : (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Manage ${u.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              setNewRole(u.role);
                              setRoleFor(u);
                            }}
                          >
                            <UserCog /> Change role
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setPending({ kind: "link", user: u })} disabled={!u.isActive}>
                            <Link2 /> Create password link
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setPending({ kind: "signout", user: u })}>
                            <LogOut /> Sign out everywhere
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setPending({ kind: "mfa", user: u })} disabled={!u.mfa}>
                            <ShieldOff /> Reset two-factor
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => setPending({ kind: "active", user: u })} variant={u.isActive ? "destructive" : "default"}>
                            <Power /> {u.isActive ? "Disable account" : "Enable account"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>

      <Dialog open={!!roleFor} onOpenChange={(o) => !o && setRoleFor(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription>{roleFor ? `${roleFor.name} is ${ROLE_LABELS[roleFor.role]} now. Each account has one role.` : ""}</DialogDescription>
          </DialogHeader>
          <Field label="New role">
            <Select value={newRole} onValueChange={(v) => setNewRole(v as AdminRole)}>
              <SelectTrigger className="w-full" aria-label="New role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ADMIN_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRoleFor(null)}>
              Cancel
            </Button>
            <Button
              variant="brand"
              disabled={!roleFor || newRole === roleFor.role}
              onClick={() => {
                if (roleFor) setPending({ kind: "role", user: roleFor, role: newRole });
                setRoleFor(null);
              }}
            >
              <KeyRound /> Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {pending && d && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPending(null)}
          title={d.title}
          description={d.body}
          confirmLabel={d.label}
          danger={d.danger}
          busy={busy}
          typeToConfirm={d.typeEmail ? pending.user.email : undefined}
          typeLabel={d.typeEmail ? `Type ${pending.user.email} to confirm` : undefined}
          onConfirm={() => void go(pending)}
        />
      )}
      <AddAdminDialog open={adding} onOpenChange={setAdding} onCreated={(url) => setLink({ url, invite: true })} />
      <LinkDialog link={link?.url ?? null} invite={!!link?.invite} onClose={() => setLink(null)} />
    </div>
  );
}
