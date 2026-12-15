import { SearchX } from "lucide-react";
import { ProductGrid } from "@/components/products/product-grid";
import { CatalogueEmpty } from "@/components/shared/catalogue-empty";
import { getStoreSettings } from "@/lib/settings";
import { getBrands, getCategories, getMotorcycleOptions, getProducts, getPublicProductCount } from "@/services/catalog";
import { FilterPanel, MobileFilters } from "./shop-filters";
import { PendingBar, PendingFade, ShopNavProvider } from "./shop-nav";
import { Pagination } from "./pagination";
import { parseUrlState, toFilters, type RawParams } from "./shop-query";
import { ActiveFilters, CategoryChips, ClearFiltersButton, SortSelect } from "./shop-toolbar";

type Props = {
  basePath: string;
  searchParams: RawParams;
  /** When set, results are locked to this category and its subcategories (category pages). */
  lockCategory?: string;
  /** Shop-by-bike mode: results are fixed to this motorcycle + model year (resolved server-side). */
  fixedBike?: { slug: string; year: number };
  /** Category chips (with counts) for the fixed bike. */
  facets?: { slug: string; name: string; count: number }[];
  /** Rendered instead of the whole browser when there are no results and no filters are active. */
  emptyFallback?: React.ReactNode;
};

/** Server component: fetches products for the URL state and lays out filters + results. */
export async function ShopBrowser({ basePath, searchParams, lockCategory, fixedBike, facets, emptyFallback }: Props) {
  const parsed = parseUrlState(searchParams);
  const state = lockCategory ? { ...parsed, category: [] } : parsed;
  const filters = toFilters(state);
  if (lockCategory) filters.category = [lockCategory];
  if (fixedBike) {
    filters.bike = fixedBike.slug;
    filters.year = fixedBike.year;
  }

  const [result, categories, brands, bikes, overall, settings] = await Promise.all([
    getProducts(filters),
    getCategories(),
    getBrands(),
    getMotorcycleOptions(),
    getPublicProductCount(),
    getStoreSettings(),
  ]);

  const hasFilters = !!(
    state.q ||
    state.category.length ||
    state.brand.length ||
    state.min != null ||
    state.max != null ||
    state.availability
  );
  if (result.total === 0 && !hasFilters) {
    // nothing to filter: either the whole catalogue is empty (premium "being updated" state) or,
    // on a bike listing, that bike simply has no public accessories yet
    if (fixedBike && emptyFallback && overall > 0) {
      return <div className="container-x py-14 sm:py-20">{emptyFallback}</div>;
    }
    return (
      <div className="container-x py-14 sm:py-20">
        <CatalogueEmpty whatsappNumber={settings.whatsappNumber} />
      </div>
    );
  }

  // main categories, each followed by its subcategories
  const catOptions = categories.flatMap((c) =>
    [c, ...c.children].map((o) => ({ slug: o.slug, name: o.name, productCount: o.productCount, parent: o.parent?.slug })),
  );
  // only brands that currently have products are useful as filters
  const brandOptions = brands
    .filter((b) => b.productCount > 0 || state.brand.includes(b.slug))
    .map((b) => ({ slug: b.slug, name: b.name, productCount: b.productCount }));
  const panel = {
    categories: catOptions,
    brands: brandOptions,
    bikes,
    priceBounds: result.priceBounds,
    hideCategories: !!lockCategory || !!fixedBike,
    hideBike: !!fixedBike,
  };

  const from = result.total === 0 ? 0 : (result.page - 1) * result.perPage + 1;
  const to = Math.min(result.page * result.perPage, result.total);

  return (
    <ShopNavProvider basePath={basePath} lockCategory={lockCategory}>
      <div className="container-x py-10 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[17rem_1fr] xl:grid-cols-[18rem_1fr] xl:gap-14">
          <aside aria-label="Product filters" className="hidden lg:block">
            <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2">
              <FilterPanel {...panel} idPrefix="d" />
            </div>
          </aside>

          <div className="min-w-0">
            {fixedBike && facets && facets.length > 0 && <CategoryChips facets={facets} />}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
              <p aria-live="polite" role="status" className="text-sm text-text-muted">
                {result.total === 0 ? (
                  "No products found"
                ) : (
                  <>
                    Showing{" "}
                    <span className="tabular-nums text-white">
                      {from}–{to}
                    </span>{" "}
                    of <span className="tabular-nums text-white">{result.total}</span> {result.total === 1 ? "product" : "products"}
                  </>
                )}
              </p>
              <div className="flex items-center gap-3">
                <MobileFilters {...panel} total={result.total} />
                <SortSelect />
              </div>
            </div>
            <PendingBar />

            <div className="mt-5 empty:hidden">
              <ActiveFilters categories={catOptions} brands={brandOptions} bikes={bikes} hideCategories={!!lockCategory} />
            </div>

            <PendingFade className="mt-8">
              {result.items.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line px-6 py-20 text-center">
                  <SearchX className="mb-5 size-8 text-text-muted" strokeWidth={1.25} aria-hidden="true" />
                  <h2 className="font-heading text-xl font-semibold uppercase tracking-tight">Nothing matches those filters</h2>
                  <p className="mt-2 max-w-sm text-sm text-text-muted">
                    Try removing a filter or searching for something broader.
                  </p>
                  <ClearFiltersButton />
                </div>
              ) : (
                <ProductGrid products={result.items} priorityCount={4} className="xl:grid-cols-3 2xl:grid-cols-4" />
              )}
            </PendingFade>

            <Pagination basePath={basePath} state={state} page={result.page} pageCount={result.pageCount} />
          </div>
        </div>
      </div>
    </ShopNavProvider>
  );
}
