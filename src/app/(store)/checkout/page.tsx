import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { PageHeader } from "@/components/shared/page-header";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout (demo)",
  description: "Demo checkout for Onespot Automotive. No payment is taken.",
};

export default async function CheckoutPage() {
  const settings = await getStoreSettings();
  return (
    <>
      <PageHeader
        eyebrow="Demo checkout"
        title="Checkout"
        breadcrumbs={[{ label: "Cart", href: "/cart" }, { label: "Checkout" }]}
      />
      <section aria-label="Checkout" className="container-x py-12 sm:py-16">
        <CheckoutView freeShippingThreshold={settings.freeShippingThreshold} shippingFlatFee={settings.shippingFlatFee} />
      </section>
    </>
  );
}
