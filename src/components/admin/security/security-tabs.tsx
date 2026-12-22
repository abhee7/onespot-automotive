import { TabLinks } from "@/components/admin/fuelx/ui";
import { can } from "@/lib/auth/permissions";

const TABS = [
  { key: "account", href: "/admin/settings/security", label: "My account", permission: null },
  { key: "users", href: "/admin/settings/security/users", label: "Administrators", permission: "security.users" },
  { key: "roles", href: "/admin/settings/security/roles", label: "Roles", permission: "security.users" },
  { key: "audit", href: "/admin/settings/security/audit", label: "Audit log", permission: "security.audit" },
] as const;

/** Only the tabs this role may open. */
export function SecurityTabs({ role, active }: { role: string; active: (typeof TABS)[number]["key"] }) {
  const tabs = TABS.filter((t) => !t.permission || can(role, t.permission));
  if (tabs.length < 2) return null;
  return <TabLinks label="Security sections" tabs={tabs.map((t) => ({ href: t.href, label: t.label, active: t.key === active }))} />;
}
