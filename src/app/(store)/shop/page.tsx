import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { ShopBrowser } from "@/components/shop/shop-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop motorcycle accessories",
  description:
    "Browse helmets, riding gear, crash protection, exhausts, luggage and lighting. Filter by category, brand, price and the bike you ride.",
};

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        eyebrow="The collection"
        title="Shop"
        description="Accessories, protection and performance parts for the road. Sample catalogue shown for demonstration."
        breadcrumbs={[{ label: "Shop" }]}
      />
      <ShopBrowser basePath="/shop" searchParams={sp} />
    </>
  );
}
