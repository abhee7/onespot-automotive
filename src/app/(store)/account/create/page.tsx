import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CreateAccountForm } from "@/components/account/account-forms";
import { AccountFormPage } from "@/components/account/account-page";
import { accountsEnabled } from "@/lib/account/config";
import { getAccount } from "@/lib/account/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create an account", robots: { index: false, follow: false } };

export default async function CreateAccountPage() {
  if (!accountsEnabled()) notFound();
  if (await getAccount()) redirect("/account");
  return (
    <AccountFormPage title="Create an account" description="See your orders in one place and check out faster. You can always order without an account.">
      <CreateAccountForm />
    </AccountFormPage>
  );
}
