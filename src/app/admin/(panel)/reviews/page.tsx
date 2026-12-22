import type { Metadata } from "next";
import { PageHeader, Pagination } from "@/components/admin/common";
import { FilterBar } from "@/components/admin/filter-bar";
import { ReviewsManager } from "@/components/admin/reviews-manager";
import { requirePermission } from "@/lib/auth/guards";
import { listProductOptions, listReviews } from "@/services/admin/content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reviews" };

export default async function ReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  await requirePermission("reviews.manage");
  const sp = await searchParams;
  const [{ items, page, pageCount, total }, products] = await Promise.all([listReviews(sp), listProductOptions()]);
  return (
    <>
      <PageHeader title="Reviews" description="Sample reviews are illustrative, not real customers. Hidden reviews do not appear on the storefront." />
      <FilterBar searchPlaceholder="Search author, text or product…" filters={[{ name: "state", label: "Visibility", options: [{ value: "approved", label: "Approved" }, { value: "hidden", label: "Hidden" }] }]} />
      <ReviewsManager items={items} products={products} />
      <div className="mt-3 overflow-hidden rounded-xl bg-card shadow-[var(--admin-shadow)]">
        <Pagination basePath="/admin/reviews" params={sp} page={page} pageCount={pageCount} total={total} />
      </div>
    </>
  );
}
