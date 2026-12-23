import type { Metadata } from "next";
import { BrandsWeDealIn } from "@/components/home/brands-we-deal-in";
import { CategoryGrid } from "@/components/home/category-grid";
import { CtaBand } from "@/components/home/cta-band";
import { FeaturedProducts } from "@/components/home/featured-products";
import { Hero } from "@/components/home/hero";
import { ModificationShowcase } from "@/components/home/modification-showcase";
import { PerformanceZone } from "@/components/home/performance-zone";
import { Reviews } from "@/components/home/reviews";
import { ShopByBike } from "@/components/home/shop-by-bike";
import { WhyChoose } from "@/components/home/why-choose";
import { getStoreSettings } from "@/lib/settings";
import {
  getBikeBrands,
  getBrandWall,
  getCategories,
  getFeaturedProducts,
  getGalleryImages,
  getModifications,
  getProducts,
  getPublicProductCount,
  getReviews,
} from "@/services/catalog";
import type { CategoryDTO, ProductCardDTO } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Onespot Automotive — Motorcycle Accessories & Modifications, Pune" },
  description:
    "Upgrade your ride. Premium motorcycle accessories and precision modifications in Pune, Maharashtra. Built for riders. Made for the road.",
};

const SHELF = 8;

/** Products that can be ordered now, taken in turn from the categories that have any, for when none is marked as featured. */
async function catalogueSelection(categories: CategoryDTO[]): Promise<ProductCardDTO[]> {
  const stocked = categories.filter((c) => c.productCount > 0).slice(0, 4);
  const lists = await Promise.all(stocked.map((c) => getProducts({ category: [c.slug], availability: "in-stock", perPage: SHELF })));
  // every category gets the same share; one that runs short leaves its places to the others
  const ranked = lists.flatMap(({ items }, list) => items.map((product, rank) => ({ product, rank, list })));
  return ranked
    .sort((a, b) => a.rank - b.rank || a.list - b.list)
    .slice(0, SHELF)
    .sort((a, b) => a.list - b.list || a.rank - b.rank)
    .map((r) => r.product);
}

export default async function HomePage() {
  const [settings, categories, featured, mods, brands, gallery, reviews, productCount, bikeBrands] = await Promise.all([
    getStoreSettings(),
    getCategories(),
    getFeaturedProducts(SHELF),
    getModifications({ featuredOnly: true }),
    getBrandWall(),
    getGalleryImages(9),
    getReviews({ limit: 6 }),
    getPublicProductCount(),
    getBikeBrands(),
  ]);
  const products = featured.length > 0 ? featured : await catalogueSelection(categories);

  return (
    <>
      <Hero productCount={productCount} city={settings.city} state={settings.state} />
      <CategoryGrid categories={categories} />
      <ShopByBike brands={bikeBrands} />
      <FeaturedProducts products={products} featured={featured.length > 0} whatsappNumber={settings.whatsappNumber} />
      <PerformanceZone categories={categories} />
      <BrandsWeDealIn brands={brands} />
      <ModificationShowcase mods={mods} gallery={gallery} whatsappNumber={settings.whatsappNumber} />
      <WhyChoose />
      <Reviews reviews={reviews} />
      <CtaBand whatsappNumber={settings.whatsappNumber} />
    </>
  );
}
