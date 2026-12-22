import { AdminShell } from "@/components/admin/admin-shell";
import { ReauthProvider } from "@/components/admin/reauth";
import { getAuthState, requireUser } from "@/lib/auth/guards";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Layouts are not re-run on every navigation: each page checks its own permission as well.
export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireUser();
  const state = await getAuthState();
  const { demoMode } = await getStoreSettings();
  return (
    <AdminShell demo={demoMode} user={{ name: user.name, email: user.email, role: user.role }}>
      {children}
      <ReauthProvider hasMfa={!!state?.session.user.mfaEnabledAt} />
    </AdminShell>
  );
}
