import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { PageHeader, TableCard } from "@/components/admin/common";
import { SecurityTabs } from "@/components/admin/security/security-tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/guards";
import { ADMIN_ROLES, ALL_PERMISSIONS, PERMISSIONS, ROLE_LABELS, can, mfaRequired } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Roles" };

export default async function RolesPage() {
  const user = await requirePermission("security.users");
  return (
    <>
      <PageHeader title="Roles" description="What each role may do. The rules are fixed in code and each account gets one role. To change what someone can do, give them another role." />
      <SecurityTabs role={user.role} active="roles" />
      <TableCard>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 z-10 min-w-64 bg-card">Permission</TableHead>
                {ADMIN_ROLES.map((r) => (
                  <TableHead key={r} className="whitespace-nowrap text-center">
                    {ROLE_LABELS[r]}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {ALL_PERMISSIONS.map((p) => (
                <TableRow key={p}>
                  <TableCell className="sticky left-0 z-10 min-w-64 whitespace-normal bg-card">
                    <span className="block text-sm">{PERMISSIONS[p]}</span>
                    <span className="block font-mono text-[11px] text-text-muted">{p}</span>
                  </TableCell>
                  {ADMIN_ROLES.map((r) =>
                    can(r, p) ? (
                      <TableCell key={r} className="text-center text-success">
                        <Check className="mx-auto size-4" aria-label="Allowed" />
                      </TableCell>
                    ) : (
                      <TableCell key={r} className="text-center text-text-muted/50">
                        <Minus className="mx-auto size-4" aria-label="Not allowed" />
                      </TableCell>
                    ),
                  )}
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="sticky left-0 z-10 whitespace-normal bg-card text-sm font-medium">Must use two-factor sign-in</TableCell>
                {ADMIN_ROLES.map((r) => (
                  <TableCell key={r} className="text-center text-sm">
                    {mfaRequired(r) ? "Yes" : "No"}
                  </TableCell>
                ))}
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </TableCard>
    </>
  );
}
