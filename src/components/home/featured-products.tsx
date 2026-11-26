import { ProductGrid } from "@/components/products/product-grid";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import type { ProductCardDTO } from "@/types";

export function FeaturedProducts({ products }: { products: ProductCardDTO[] }) {
  if (products.length === 0) return null;
  return (
    <section aria-label="Featured products" className="border-t border-line bg-surface/40 py-20 sm:py-28">
      <div className="container-x">
        <Reveal>
          <SectionHeading
            eyebrow="Featured"
            title="Rider favourites"
            description="A hand-picked selection from the collection. All products shown are sample listings for demonstration."
            action={{ href: "/shop", label: "View all" }}
          />
        </Reveal>
        <Reveal className="mt-12" delay={0.05}>
          <ProductGrid products={products} />
        </Reveal>
      </div>
    </section>
  );
}
