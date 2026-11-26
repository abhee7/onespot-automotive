import { ProductCard } from "@/components/products/product-card";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types";

type ProductGridProps = {
  products: ProductCardDTO[];
  /** Number of leading cards to load eagerly (above the fold). */
  priorityCount?: number;
  className?: string;
};

/** Responsive 2 / 3 / 4-column product grid. */
export function ProductGrid({ products, priorityCount = 0, className }: ProductGridProps) {
  return (
    <ul className={cn("grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 xl:grid-cols-4", className)}>
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard product={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}
