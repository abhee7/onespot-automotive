import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/common";
import { SecurityTabs } from "@/components/admin/security/security-tabs";
import { UsersManager } from "@/components/admin/security/users-manager";
import { requirePermission } from "@/lib/auth/guards";
import { isAdminRole } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/format";
import { listAdminUsers } from "@/services/admin/security";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administrators" };

export default async function AdminUsersPage() {
  const user = await requirePermission("security.users");
  const users = await listAdminUsers();
  return (
    <>
      <PageHeader title="Administrators" description="Who can sign in to this admin, with which role. Every change here signs the person out and is written to the audit log." />
      <SecurityTabs role={user.role} active="users" />
      <UsersManager
        selfId={user.id}
        rows={users.flatMap((u) => (!isAdminRole(u.role) ? [] : [{
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
          mfa: !!u.mfaEnabledAt,
          lastLogin: u.lastLoginAt ? formatDateTime(u.lastLoginAt) : null,
          created: formatDateTime(u.createdAt),
          activeSessions: u.activeSessions,
        }]))}
      />
    </>
  );
}
