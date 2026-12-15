import { ProductGrid } from "@/components/products/product-grid";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { getRelatedProducts } from "@/services/catalog";
import type { ProductDetailDTO } from "@/types";

export function RelatedSkeleton() {
  return (
    <section aria-label="Loading related products" className="border-t border-line py-20 sm:py-28">
      <div className="container-x">
        <Skeleton className="h-12 w-72" />
        <div className="mt-12 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <Skeleton className="aspect-[4/5] w-full" />
              <Skeleton className="mt-4 h-3 w-1/2" />
              <Skeleton className="mt-2 h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function RelatedProducts({ product }: { product: Pick<ProductDetailDTO, "id" | "category"> }) {
  const related = await getRelatedProducts(product, 4);
  if (related.length === 0) return null;
  return (
    <section aria-label="Related products" className="border-t border-line py-20 sm:py-28">
      <div className="container-x">
        <Reveal>
          <SectionHeading
            eyebrow="You may also like"
            title="Related gear"
            action={{ href: `/categories/${product.category.slug}`, label: `More ${product.category.name}` }}
          />
        </Reveal>
        <ProductGrid products={related} className="mt-12 xl:grid-cols-4" />
      </div>
    </section>
  );
}
