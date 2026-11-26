import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { PageHeader } from "@/components/shared/page-header";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your cart",
  description: "Review the items in your Onespot Automotive cart.",
};

export default async function CartPage() {
  const settings = await getStoreSettings();
  return (
    <>
      <PageHeader eyebrow="Review" title="Your cart" breadcrumbs={[{ label: "Cart" }]} />
      <section aria-label="Cart" className="container-x py-12 sm:py-16">
        <CartView freeShippingThreshold={settings.freeShippingThreshold} shippingFlatFee={settings.shippingFlatFee} />
      </section>
    </>
  );
}
