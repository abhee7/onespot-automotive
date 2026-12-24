import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SignInForm } from "@/components/account/account-forms";
import { AccountFormPage } from "@/components/account/account-page";
import { accountsEnabled } from "@/lib/account/config";
import { getAccount } from "@/lib/account/session";
import { accountNext } from "@/validations/account";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function SignInPage({ searchParams }: PageProps<"/account/sign-in">) {
  if (!accountsEnabled()) notFound();
  const next = accountNext((await searchParams).next);
  if (await getAccount()) redirect(next);
  return (
    <AccountFormPage title="Sign in" description="See your orders and check out faster.">
      <SignInForm next={next} />
    </AccountFormPage>
  );
}
