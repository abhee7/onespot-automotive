import { AdminShell } from "@/components/admin/admin-shell";
import { requireUser } from "@/lib/auth/guards";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireUser();
  const { demoMode } = await getStoreSettings();
  return <AdminShell demo={demoMode} user={{ name: user.name, email: user.email, role: user.role }}>{children}</AdminShell>;
}
