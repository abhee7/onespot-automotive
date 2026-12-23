import type { Metadata } from "next";
import { ArrowLink } from "@/components/shared/arrow-link";
import { PageHeader } from "@/components/shared/page-header";
import { ShopBrowser } from "@/components/shop/shop-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop motorcycle accessories",
  description:
    "Browse motorcycle accessories and performance parts. Filter by category, brand, price and the bike you ride.",
};

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        eyebrow="The collection"
        title="Shop"
        description="Accessories, protection and performance parts for the road."
        breadcrumbs={[{ label: "Shop" }]}
      >
        <div className="flex flex-wrap gap-x-8 gap-y-1">
          <ArrowLink href="/shop-by-bike">Start with your motorcycle</ArrowLink>
          <ArrowLink href="/categories">Browse categories</ArrowLink>
        </div>
      </PageHeader>
      <ShopBrowser basePath="/shop" searchParams={sp} />
    </>
  );
}
