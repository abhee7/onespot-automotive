import type { Metadata } from "next";
import { PolicyPage } from "@/components/shared/policy-page";
import { shippingPolicy } from "@/content/policies";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shipping",
  description: "Where Onespot Automotive delivers, what delivery costs, and how orders are confirmed and dispatched.",
  alternates: { canonical: "/shipping" },
};

export default async function ShippingPage() {
  return <PolicyPage policy={shippingPolicy(await getStoreSettings())} />;
}