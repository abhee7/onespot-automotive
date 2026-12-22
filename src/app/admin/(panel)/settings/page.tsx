import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PageHeader, Pill } from "@/components/admin/common";
import { Section } from "@/components/admin/form-bits";
import { SettingsForm } from "@/components/admin/settings-forms";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/guards";
import { ROLE_LABELS, can } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/format";
import { getAccountInfo, getSettingsForEdit } from "@/services/admin/content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePermission("settings.edit");
  const [settings, account] = await Promise.all([getSettingsForEdit(), getAccountInfo(user.id)]);
  return (
    <>
      <PageHeader title="Settings" description="Store profile, contact details and shipping. Saving updates the whole storefront." />
      <div className="grid gap-5 2xl:grid-cols-[1fr_380px]">
        <SettingsForm initial={settings} canPayments={can(user.role, "settings.payments")} />
        <div className="space-y-5 2xl:order-last">
          <Section title="Account">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-text-muted">Name</dt>
                <dd>{account?.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Email</dt>
                <dd>{account?.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Role</dt>
                <dd>
                  <Pill tone="orange">{ROLE_LABELS[user.role]}</Pill>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Last sign-in</dt>
                <dd>{account?.lastLoginAt ? formatDateTime(account.lastLoginAt) : "—"}</dd>
              </div>
            </dl>
          </Section>
          <Section title="Password and two-factor sign-in">
            <p className="text-sm text-text-muted">Change your password, manage two-factor sign-in and see where you are signed in.</p>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/settings/security">
                <ShieldCheck /> Open Security
              </Link>
            </Button>
          </Section>
        </div>
      </div>
    </>
  );
}
