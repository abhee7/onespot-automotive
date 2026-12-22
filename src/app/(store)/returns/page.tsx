import type { Metadata } from "next";
import { PolicyPage } from "@/components/shared/policy-page";
import { returnsPolicy } from "@/content/policies";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Returns & cancellations",
  description: "Onespot Automotive does not accept returns or exchanges. How cancellations and damaged, faulty or wrong items are handled.",
  alternates: { canonical: "/returns" },
};

export default async function ReturnsPage() {
  return <PolicyPage policy={returnsPolicy(await getStoreSettings())} />;
}