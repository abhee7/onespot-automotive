import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/account/account-forms";
import { AccountFormPage } from "@/components/account/account-page";
import { accountsEnabled } from "@/lib/account/config";
import { getAccount } from "@/lib/account/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false, follow: false } };

export default async function ForgotPasswordPage() {
  if (!accountsEnabled()) notFound();
  if (await getAccount()) redirect("/account");
  return (
    <AccountFormPage title="Forgot password" description="Enter your email and we send you a link to choose a new password.">
      <ForgotPasswordForm />
    </AccountFormPage>
  );
}
