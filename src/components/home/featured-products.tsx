import { ProductGrid } from "@/components/products/product-grid";
import { CatalogueEmpty } from "@/components/shared/catalogue-empty";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import type { ProductCardDTO } from "@/types";

type FeaturedProductsProps = {
  products: ProductCardDTO[];
  /** True when the admin has marked these as featured; false for a plain selection from the catalogue. */
  featured: boolean;
  whatsappNumber: string | null;
};

export function FeaturedProducts({ products: all, featured, whatsappNumber }: FeaturedProductsProps) {
  // full rows only: 8 or 4 cards in the four-column grid, 6 or 3 where it has three columns (md to xl)
  const products = all.length >= 8 ? all.slice(0, 8) : all.length >= 4 ? all.slice(0, 4) : all;
  const threeColumns = products.length === 8 ? "md:max-xl:[&>li:nth-child(n+7)]:hidden" : products.length === 4 ? "md:max-xl:[&>li:nth-child(n+4)]:hidden" : undefined;
  return (
    <Section tone="ink-2" aria-labelledby="featured-title">
      <Reveal>
        <SectionHeading
          id="featured-title"
          eyebrow={featured ? "Featured" : "From the shop"}
          title={featured ? "Picked by Onespot" : "In the catalogue"}
          description={featured ? "Parts and gear our team chose to put up front." : "A few of the parts you can order today."}
          action={products.length > 0 ? { href: "/shop", label: "View all products" } : undefined}
        />
      </Reveal>
      <Reveal className="mt-10 sm:mt-14" delay={0.05}>
        {products.length > 0 ? <ProductGrid products={products} className={threeColumns} /> : <CatalogueEmpty whatsappNumber={whatsappNumber} />}
      </Reveal>
    </Section>
  );
}
