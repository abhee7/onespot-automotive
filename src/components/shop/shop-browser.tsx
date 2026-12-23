import { SearchX } from "lucide-react";
import { CompareBar } from "@/components/compare/compare-bar";
import { ProductGrid } from "@/components/products/product-grid";
import { CatalogueEmpty } from "@/components/shared/catalogue-empty";
import { EmptyState } from "@/components/shared/empty-state";
import { getStoreSettings } from "@/lib/settings";
import { getBrands, getCategories, getMotorcycleOptions, getProducts, getPublicProductCount } from "@/services/catalog";
import { FilterPanel, MobileFilters, ShopSearch } from "./shop-filters";
import { SHOP_GRID, SHOP_LAYOUT } from "./shop-layout";
import { PendingBar, PendingFade, ShopNavProvider } from "./shop-nav";
import { Pagination } from "./pagination";
import { hrefFor, parseUrlState, toFilters, type RawParams } from "./shop-query";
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
    state.availability ||
    (state.bike && !fixedBike)
  );
  if (result.total === 0 && !hasFilters) {
    // nothing to filter: either the whole catalogue is empty ("being updated"), or this bike or category simply has no
    // public products yet, which the page explains itself
    return (
      <div className="container-x section-y-sm">
        {emptyFallback && overall > 0 ? emptyFallback : <CatalogueEmpty whatsappNumber={settings.whatsappNumber} />}
      </div>
    );
  }

  // Main categories, each followed by its subcategories. Only options that currently have products are useful as
  // filters; a selected one always stays, so it can be unticked.
  const catOptions = categories
    .flatMap((c) => [c, ...c.children].map((o) => ({ slug: o.slug, name: o.name, productCount: o.productCount, parent: o.parent?.slug })))
    .filter((c) => c.productCount > 0 || state.category.includes(c.slug));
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

  // A motorcycle filter returns verified and unverified fitment alike, so the cards say "Listed for".
  // Without the year: a year filter also returns records that have no years.
  const bikeSlug = filters.bike;
  const bikeModel = bikeSlug ? bikes.flatMap((b) => b.models).find((m) => m.slug === bikeSlug) : undefined;
  const fitNote = bikeModel ? `Listed for ${bikeModel.model}` : undefined;

  const from = result.total === 0 ? 0 : (result.page - 1) * result.perPage + 1;
  const to = Math.min(result.page * result.perPage, result.total);

  return (
    <ShopNavProvider basePath={basePath} lockCategory={lockCategory}>
      <div className="container-x py-8 sm:py-12">
        <div className={SHOP_LAYOUT}>
          {/* The rail scrolls with the page: no scroll area of its own, so every filter is always reachable */}
          <aside aria-label="Product filters" className="hidden lg:block">
            <h2 className="type-h3 flex h-12 items-center">Filters</h2>
            <div className="mt-6">
              <FilterPanel {...panel} idPrefix="d" />
            </div>
          </aside>

          <div className="min-w-0">
            {fixedBike && facets && facets.length > 0 && <CategoryChips facets={facets} />}
            <h2 className="sr-only">Products</h2>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
              <ShopSearch className="lg:flex-1" />
              <div className="grid grid-cols-2 gap-3 lg:block">
                <MobileFilters {...panel} total={result.total} className="w-full lg:hidden" />
                <SortSelect />
              </div>
            </div>

            <div className="mt-6 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
              <p aria-live="polite" role="status" className="text-sm text-text-muted">
                {result.total === 0 ? (
                  "No products found"
                ) : result.items.length === 0 ? (
                  <>
                    <span className="tabular-nums text-white">{result.total}</span> {result.total === 1 ? "product" : "products"}
                  </>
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
              <ActiveFilters categories={catOptions} brands={brandOptions} bikes={bikes} />
            </div>
            <PendingBar />

            <PendingFade className="mt-4">
              {result.items.length > 0 ? (
                <ProductGrid products={result.items} priorityCount={4} fitNote={fitNote} className={SHOP_GRID} />
              ) : result.total > 0 ? (
                <EmptyState
                  icon={SearchX}
                  title="There is nothing on this page"
                  description={`These results have ${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"}.`}
                  action={{ href: hrefFor(basePath, { ...state, page: undefined }), label: "Go to the first page" }}
                />
              ) : (
                <EmptyState icon={SearchX} title="Nothing matches those filters" description="Try removing a filter or searching for something broader.">
                  <ClearFiltersButton />
                </EmptyState>
              )}
            </PendingFade>

            {result.items.length > 0 && <Pagination basePath={basePath} state={state} page={result.page} pageCount={result.pageCount} />}
          </div>
        </div>
      </div>
      <CompareBar />
    </ShopNavProvider>
  );
}
