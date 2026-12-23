import { ProductCard } from "@/components/products/product-card";
import { PRODUCT_GRID_CLASS } from "@/components/shared/skeletons";
import { cn } from "@/lib/utils";
import type { ProductCardDTO } from "@/types";

type ProductGridProps = {
  products: ProductCardDTO[];
  /** Number of leading cards to load eagerly (above the fold). */
  priorityCount?: number;
  /** Compatibility line shown on every card, e.g. on a listing already limited to one motorcycle. See ProductCard. */
  fitNote?: string;
  className?: string;
};

/** Responsive 2 / 3 / 4-column product grid. Loading state: ProductGridSkeleton. */
export function ProductGrid({ products, priorityCount = 0, fitNote, className }: ProductGridProps) {
  return (
    <ul className={cn(PRODUCT_GRID_CLASS, className)}>
      {products.map((p, i) => (
        <li key={p.id} className="min-w-0">
          <ProductCard product={p} priority={i < priorityCount} fitNote={fitNote} />
        </li>
      ))}
    </ul>
  );
}
