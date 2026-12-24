import type { Metadata } from "next";
import { PolicyPage } from "@/components/shared/policy-page";
import { privacyPolicy } from "@/content/policies";
import { accountsEnabled } from "@/lib/account/config";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Onespot Automotive collects, uses and protects your personal information.",
  alternates: { canonical: "/privacy" },
};

export default async function PrivacyPage() {
  return <PolicyPage policy={privacyPolicy(await getStoreSettings(), accountsEnabled())} />;
}