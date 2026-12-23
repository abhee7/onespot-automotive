import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SetPasswordForm } from "@/components/account/account-forms";
import { AccountFormPage } from "@/components/account/account-page";
import { supabaseConfig } from "@/lib/account/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Choose your password", robots: { index: false, follow: false } };

/** Where the links in Supabase's emails lead, for customers and administrators. Works for a signed-in customer too: the link decides which account it is about. */
export default function SetPasswordPage() {
  if (!supabaseConfig()) notFound();
  return (
    <AccountFormPage title="Choose your password" description="Pick one that you do not use anywhere else.">
      <SetPasswordForm />
    </AccountFormPage>
  );
}
