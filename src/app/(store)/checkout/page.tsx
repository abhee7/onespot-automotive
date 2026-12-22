import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { PageHeader } from "@/components/shared/page-header";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Place your order with Onespot Automotive. No online payment is taken.",
};

export default async function CheckoutPage() {
  const settings = await getStoreSettings();
  return (
    <>
      <PageHeader
        eyebrow={settings.demoMode ? "Demo checkout" : "Your order"}
        title="Checkout"
        breadcrumbs={[{ label: "Cart", href: "/cart" }, { label: "Checkout" }]}
      />
      <section aria-label="Checkout" className="container-x py-12 sm:py-16">
        <CheckoutView freeShippingThreshold={settings.freeShippingThreshold} shippingFlatFee={settings.shippingFlatFee} demo={settings.demoMode} />
      </section>
    </>
  );
}
