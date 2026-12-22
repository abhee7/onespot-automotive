import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/admin/auth-card";
import { SignOutLink } from "@/components/admin/sign-out-link";
import { VerifyForm } from "@/components/admin/verify-form";
import { getAuthState } from "@/lib/auth/guards";
import { safeNext } from "@/lib/auth/safe-next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Two-factor sign-in" };

export default async function VerifyPage({ searchParams }: PageProps<"/admin/verify">) {
  const sp = await searchParams;
  const next = safeNext(Array.isArray(sp.next) ? sp.next[0] : sp.next);

  const state = await getAuthState();
  if (!state) redirect("/admin/login");
  if (state.stage === "ready") redirect(next);
  if (state.stage === "enrol") redirect("/admin/mfa-setup");

  return (
    <AuthCard subtitle="Two-factor sign-in" footer={<SignOutLink />}>
      <VerifyForm next={next} />
    </AuthCard>
  );
}
