import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SetPasswordForm } from "@/components/account/account-forms";
import { AccountFormPage } from "@/components/account/account-page";
import { accountsEnabled } from "@/lib/account/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Choose your password", robots: { index: false, follow: false } };

/** Where the links in our emails lead. Works for a signed-in customer too: the link decides which account it is about. */
export default function SetPasswordPage() {
  if (!accountsEnabled()) notFound();
  return (
    <AccountFormPage title="Choose your password" description="You are signed in as soon as it is saved.">
      <SetPasswordForm />
    </AccountFormPage>
  );
}
