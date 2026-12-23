import { cn } from "@/lib/utils";

/** Columns and gaps of <ProductGrid>. Kept here so a loading page does not pull in the card itself. */
export const PRODUCT_GRID_CLASS = "grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4 xl:gap-6";

/** Same boxes as <ProductCard>, so nothing moves when the products arrive. */
export function ProductCardSkeleton() {
  return (
    <div className="card-surface flex h-full flex-col overflow-hidden">
      <div className="skeleton aspect-square rounded-none" />
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div className="skeleton h-4 w-1/2" />
        <div className="skeleton mt-2.5 h-4 w-full" />
        <div className="skeleton mt-2 h-4 w-2/3" />
        <div className="skeleton mt-4 h-5 w-24" />
        <div className="skeleton mt-3 h-4 w-20" />
        <div className="skeleton mt-4 h-11 w-full" />
      </div>
    </div>
  );
}

/** Loading state of <ProductGrid>. Pass the same className as the grid it stands in for. */
export function ProductGridSkeleton({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading products">
      <div aria-hidden="true" className={cn(PRODUCT_GRID_CLASS, className)}>
        {Array.from({ length: count }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

/** Loading state of <PageHeader> without a photo. */
export function PageHeaderSkeleton() {
  return (
    <div aria-hidden="true" className="border-b border-line bg-ink-2">
      <div className="container-x py-10 sm:py-14 lg:py-16">
        <div className="skeleton h-5 w-40" />
        <div className="skeleton mt-8 h-5 w-32" />
        <div className="skeleton mt-4 h-12 w-72 max-w-full sm:h-16" />
        <div className="skeleton mt-6 h-5 w-full max-w-lg" />
      </div>
    </div>
  );
}
