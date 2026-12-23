import { PageHeaderSkeleton, ProductGridSkeleton } from "@/components/shared/skeletons";
import { SHOP_GRID, SHOP_LAYOUT } from "@/components/shop/shop-layout";

export default function ShopLoading() {
  return (
    <>
      <PageHeaderSkeleton />
      <div className="container-x py-8 sm:py-12">
        <div className={SHOP_LAYOUT}>
          <div aria-hidden="true" className="hidden space-y-8 pt-[4.5rem] lg:block">
            {[5, 3, 2, 3].map((rows, i) => (
              <div key={i} className="space-y-3 border-t border-line pt-5">
                <div className="skeleton h-5 w-28" />
                {Array.from({ length: rows }, (_, r) => (
                  <div key={r} className="skeleton h-5 w-full" />
                ))}
              </div>
            ))}
          </div>
          <div className="min-w-0">
            <div aria-hidden="true">
              <div className="skeleton h-12 w-full" />
              <div className="mt-3 grid grid-cols-2 gap-3 lg:hidden">
                <div className="skeleton h-11" />
                <div className="skeleton h-11" />
              </div>
              <div className="mt-6 flex min-h-11 items-center border-t border-line pt-4">
                <div className="skeleton h-5 w-48" />
              </div>
            </div>
            <ProductGridSkeleton count={6} className={`mt-4 ${SHOP_GRID}`} />
          </div>
        </div>
      </div>
    </>
  );
}
