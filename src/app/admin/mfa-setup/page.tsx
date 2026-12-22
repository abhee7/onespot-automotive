import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { AuthCard } from "@/components/admin/auth-card";
import { MfaSetupForm } from "@/components/admin/mfa-setup-form";
import { SignOutLink } from "@/components/admin/sign-out-link";
import { getAuthState } from "@/lib/auth/guards";
import { beginMfaSetup } from "@/services/admin/security";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set up two-factor sign-in" };

/** Serves both people who must set it up before they get in and signed-in people who choose to. */
export default async function MfaSetupPage() {
  const state = await getAuthState();
  if (!state) redirect("/admin/login");
  if (state.stage === "verify") redirect("/admin/verify");

  // Already on: the form sends the person to the admin. A redirect here would also run when the page re-renders right after
  // the set-up action, and the recovery codes would disappear before anybody could read them.
  const on = !!state.session.user.mfaEnabledAt;
  const setup = on ? null : await beginMfaSetup(state.user.id);
  const qr = setup && (await QRCode.toDataURL(setup.url, { margin: 1, width: 208, errorCorrectionLevel: "M" }));

  return (
    <AuthCard
      subtitle="Two-factor sign-in"
      footer={
        state.stage === "enrol" ? (
          <SignOutLink />
        ) : (
          <Link href="/admin/settings/security" className="hover:text-foreground">
            ← Back to Security
          </Link>
        )
      }
    >
      <MfaSetupForm required={state.stage === "enrol"} setup={setup && qr ? { secret: setup.secret, qr } : null} />
    </AuthCard>
  );
}
