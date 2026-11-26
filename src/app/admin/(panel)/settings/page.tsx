import type { Metadata } from "next";
import { PageHeader, Pill } from "@/components/admin/common";
import { Section } from "@/components/admin/form-bits";
import { PasswordForm, SettingsForm } from "@/components/admin/settings-forms";
import { requireRole } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { getAccountInfo, getSettingsForEdit } from "@/services/admin/content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireRole(["ADMIN"]); // STAFF are redirected to /admin?denied=1
  const [settings, account] = await Promise.all([getSettingsForEdit(), getAccountInfo(user.id)]);
  return (
    <>
      <PageHeader title="Settings" description="Store profile, contact details and shipping. Saving updates the whole storefront." />
      <div className="grid gap-5 2xl:grid-cols-[1fr_380px]">
        <SettingsForm initial={settings} />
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
                  <Pill tone="orange">{account?.role}</Pill>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Last sign-in</dt>
                <dd>{account?.lastLoginAt ? formatDateTime(account.lastLoginAt) : "—"}</dd>
              </div>
            </dl>
          </Section>
          <Section title="Change password">
            <PasswordForm />
          </Section>
        </div>
      </div>
    </>
  );
}
