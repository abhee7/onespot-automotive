import { Skeleton } from "@/components/ui/skeleton";

export default function ShopLoading() {
  return (
    <>
      <div className="border-b border-line bg-surface">
        <div className="container-x pb-14 pt-16 sm:pb-20 sm:pt-24">
          <Skeleton className="mb-8 h-3 w-40" />
          <Skeleton className="h-16 w-64 sm:h-20" />
          <Skeleton className="mt-6 h-4 w-full max-w-lg" />
        </div>
      </div>
      <div className="container-x grid gap-10 py-14 lg:grid-cols-[17rem_1fr]">
        <div className="hidden space-y-6 lg:block">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div>
          <Skeleton className="mb-8 h-10 w-full" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i}>
                <Skeleton className="aspect-[4/5] w-full" />
                <Skeleton className="mt-4 h-3 w-1/2" />
                <Skeleton className="mt-2 h-4 w-3/4" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
