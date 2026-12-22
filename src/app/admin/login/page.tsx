import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/admin/auth-card";
import { LoginForm } from "@/components/admin/login-form";
import { getAuthState } from "@/lib/auth/guards";
import { safeNext } from "@/lib/auth/safe-next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const sp = await searchParams;
  const next = safeNext(Array.isArray(sp.next) ? sp.next[0] : sp.next);

  const state = await getAuthState();
  if (state?.stage === "ready") redirect(next);
  if (state?.stage === "verify") redirect(`/admin/verify?next=${encodeURIComponent(next)}`);
  if (state?.stage === "enrol") redirect("/admin/mfa-setup");

  return (
    <AuthCard subtitle="Sign in to manage the store">
      <LoginForm next={next} />
    </AuthCard>
  );
}
