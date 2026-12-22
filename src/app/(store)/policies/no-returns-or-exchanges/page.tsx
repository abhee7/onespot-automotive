import type { Metadata } from "next";
import { PolicyPage } from "@/components/shared/policy-page";
import { NO_RETURNS_PATH, noReturnsPolicy } from "@/content/policies";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "No Returns or Exchanges",
  description:
    "Onespot Automotive does not accept returns or exchanges for change of mind or wrong selection. How damaged, defective or incorrectly supplied orders, refunds and cancellations are handled.",
  alternates: { canonical: NO_RETURNS_PATH },
};

export default async function NoReturnsPage() {
  return <PolicyPage policy={noReturnsPolicy(await getStoreSettings())} />;
}
