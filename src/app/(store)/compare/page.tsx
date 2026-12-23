import type { Metadata } from "next";
import { GitCompareArrows, Info } from "lucide-react";
import { OpenSavedComparison } from "@/components/compare/compare-controls";
import { getCompareProduct } from "@/components/compare/compare-data";
import { COMPARE_PATH, MAX_COMPARE, parseCompareSlugs } from "@/components/compare/compare-query";
import { CompareTable } from "@/components/compare/compare-table";
import { ArrowLink } from "@/components/shared/arrow-link";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Compare products",
  description: "Compare price, availability, compatibility and specifications of motorcycle parts side by side.",
  alternates: { canonical: COMPARE_PATH },
  // one page per combination of products: nothing for a search engine
  robots: { index: false, follow: false },
};

export default async function ComparePage({ searchParams }: PageProps<"/compare">) {
  const sp = await searchParams;
  const slugs = parseCompareSlugs(sp.p);
  const found = await Promise.all(slugs.map(getCompareProduct));
  const columns = found.filter((c) => c !== null);
  const missing = slugs.length - columns.length;

  return (
    <>
      <PageHeader
        title="Compare products"
        description={`Price, availability, compatibility and specifications side by side, for up to ${MAX_COMPARE} products.`}
        breadcrumbs={[{ label: "Shop", href: "/shop" }, { label: "Compare" }]}
      />
      <Section space="sm" aria-label="Comparison">
        {missing > 0 && (
          <p role="status" className="mb-8 flex items-start gap-3 rounded-card border border-line-strong bg-surface p-4 text-[0.9375rem] leading-relaxed">
            <Info className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
            {missing === 1 ? "One product is no longer available in the shop, so it is not shown." : `${missing} products are no longer available in the shop, so they are not shown.`}
          </p>
        )}

        {columns.length === 0 ? (
          <EmptyState
            as="h2"
            icon={GitCompareArrows}
            title="Nothing to compare yet"
            description={`Choose "Compare" on a product card or product page to add it here. You can compare up to ${MAX_COMPARE} products.`}
            action={{ href: "/shop", label: "Browse the shop" }}
          >
            <OpenSavedComparison />
          </EmptyState>
        ) : (
          <>
            {columns.length === 1 && (
              <p className="mb-8 text-[0.9375rem] text-text-muted">Add at least one more product from the shop to see the differences.</p>
            )}
            <CompareTable columns={columns} />
            <div className="mt-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-line pt-6">
              <p className="max-w-xl text-sm leading-relaxed text-text-muted">
                Specifications are shown as listed for each product. Always confirm fitment with Onespot before ordering.
              </p>
              <ArrowLink href="/shop">Back to the shop</ArrowLink>
            </div>
          </>
        )}
      </Section>
    </>
  );
}
