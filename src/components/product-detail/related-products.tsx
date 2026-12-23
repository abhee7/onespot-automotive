import { ProductGrid } from "@/components/products/product-grid";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { ProductGridSkeleton } from "@/components/shared/skeletons";
import { getRelatedProducts } from "@/services/catalog";
import type { ProductDetailDTO } from "@/types";

export function RelatedSkeleton() {
  return (
    <Section divided aria-label="Loading related products">
      <div className="skeleton h-12 w-72 max-w-full" aria-hidden="true" />
      <ProductGridSkeleton count={4} className="mt-10 md:grid-cols-4 sm:mt-14" />
    </Section>
  );
}

export async function RelatedProducts({ product }: { product: Pick<ProductDetailDTO, "id" | "category"> }) {
  const related = await getRelatedProducts(product, 4);
  if (related.length === 0) return null;
  return (
    <Section divided aria-labelledby="related-title">
      <SectionHeading
        id="related-title"
        eyebrow="You may also like"
        title="Related gear"
        action={{ href: `/categories/${product.category.slug}`, label: `More ${product.category.name}` }}
      />
      <ProductGrid products={related} className="mt-10 md:grid-cols-4 sm:mt-14" />
    </Section>
  );
}
