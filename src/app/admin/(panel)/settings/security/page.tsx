import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ShieldAlert, UserX } from "lucide-react";
import { PageHeader, Pill } from "@/components/admin/common";
import { Section } from "@/components/admin/form-bits";
import { PasswordForm, SessionsCard, TwoFactorCard } from "@/components/admin/security/account-panels";
import { SecurityTabs } from "@/components/admin/security/security-tabs";
import { describeUserAgent } from "@/components/admin/security/ua";
import { requireUser } from "@/lib/auth/guards";
import { ROLE_LABELS, can, mfaRequired } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/format";
import { getSecurityNotices, getSecurityOverview } from "@/services/admin/security";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Security" };

const RESULT_TONE = { SUCCESS: "green", FAILURE: "red", DENIED: "orange" } as const;
const ACTION_LABEL: Record<string, string> = { LOGIN: "Sign-in", LOGIN_NEW_DEVICE: "Sign-in from a new browser", MFA_VERIFY: "Two-factor code", LOGOUT: "Sign-out" };

function Stat({ icon: Icon, label, value, warn }: { icon: typeof ShieldAlert; label: string; value: number; warn: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-line px-3 py-2.5">
      <span className={warn ? "flex size-9 items-center justify-center rounded-full bg-warning/15 text-warning" : "flex size-9 items-center justify-center rounded-full bg-brand-soft text-brand"}>
        <Icon className="size-4" />
      </span>
      <span>
        <span className="block text-xs text-text-muted">{label}</span>
        <span className="block text-lg font-bold leading-tight">{value}</span>
      </span>
    </div>
  );
}

// Every signed-in admin can open this page for their own account. Only the notices need security.audit.
export default async function SecurityPage() {
  const user = await requireUser();
  const showNotices = can(user.role, "security.audit");
  const [overview, notices] = await Promise.all([getSecurityOverview(user.id), showNotices ? getSecurityNotices() : null]);
  const { codesLeft, sessions, history } = overview;
  const me = overview.user;

  return (
    <>
      <PageHeader title="Security" description="Your password, two-factor sign-in and the devices where you are signed in." />
      <SecurityTabs role={user.role} active="account" />

      {notices && (
        <Section title="Last 7 days" description="Warnings and alerts from the audit log." className="mb-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat icon={AlertTriangle} label="Failed sign-ins and codes" value={notices.failedLogins} warn={notices.failedLogins > 0} />
            <Stat icon={ShieldAlert} label="Refused access" value={notices.denied} warn={notices.denied > 0} />
            <Stat icon={UserX} label="Active admins without two-factor" value={notices.usersWithoutMfa} warn={notices.usersWithoutMfa > 0} />
          </div>
          {notices.notices.length > 0 && (
            <ul className="divide-y divide-border rounded-md border border-line text-sm">
              {notices.notices.map((n) => (
                <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                  <Pill tone={n.severity === "ALERT" ? "red" : "amber"}>{n.severity === "ALERT" ? "Alert" : "Warning"}</Pill>
                  <span className="min-w-0 flex-1">{n.summary}</span>
                  <span className="text-xs text-text-muted">{formatDateTime(n.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin/settings/security/audit" className="text-sm text-brand hover:underline">
            Open the audit log
          </Link>
        </Section>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Account">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-text-muted">Name</dt>
              <dd>{user.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-muted">Email</dt>
              <dd className="break-all">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-muted">Role</dt>
              <dd>
                <Pill tone="orange">{ROLE_LABELS[user.role]}</Pill>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-muted">Password changed</dt>
              <dd>{me.passwordChangedAt ? formatDateTime(me.passwordChangedAt) : "Not recorded"}</dd>
            </div>
          </dl>
        </Section>

        <Section title="Two-factor sign-in" description="A code from an app on your phone, asked after the password.">
          <TwoFactorCard enabledAt={me.mfaEnabledAt ? formatDateTime(me.mfaEnabledAt) : null} codesLeft={codesLeft} canDisable={!mfaRequired(user.role)} />
        </Section>

        <Section title="Change password">
          <PasswordForm />
        </Section>

        <Section title="Where you are signed in" description="Sessions end after 45 minutes without activity.">
          <SessionsCard
            sessions={sessions.map((s) => ({
              id: s.id,
              device: describeUserAgent(s.userAgent),
              ip: s.ip ?? "unknown",
              created: formatDateTime(s.createdAt),
              lastSeen: formatDateTime(s.lastSeenAt),
              expires: formatDateTime(s.expiresAt),
              current: s.id === user.sessionId,
            }))}
          />
        </Section>
      </div>

      <Section title="Sign-in history" description="Your last 25 sign-ins, codes and sign-outs." className="mt-5">
        {history.length === 0 ? (
          <p className="text-sm text-text-muted">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <Pill tone={RESULT_TONE[h.result as keyof typeof RESULT_TONE] ?? "gray"}>{h.result === "SUCCESS" ? "OK" : h.result === "FAILURE" ? "Failed" : "Refused"}</Pill>
                <span className="font-medium">{ACTION_LABEL[h.action] ?? h.action}</span>
                <span className="min-w-0 flex-1 text-text-muted">{h.summary}</span>
                <span className="text-xs text-text-muted">
                  {h.ip ?? "unknown IP"} · {formatDateTime(h.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
