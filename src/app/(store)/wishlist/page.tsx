import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { WishlistView } from "@/components/wishlist/wishlist-view";

export const metadata: Metadata = {
  title: "Wishlist",
  description: "Products you have saved at Onespot Automotive.",
};

export default function WishlistPage() {
  return (
    <>
      <PageHeader eyebrow="Saved for later" title="Wishlist" breadcrumbs={[{ label: "Wishlist" }]} />
      <section aria-label="Wishlist" className="container-x py-12 sm:py-16">
        <WishlistView />
      </section>
    </>
  );
}
