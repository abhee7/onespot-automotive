import type { Metadata } from "next";
import { BrandsWeDealIn } from "@/components/home/brands-we-deal-in";
import { CategoryGrid } from "@/components/home/category-grid";
import { CtaBand } from "@/components/home/cta-band";
import { FeaturedProducts } from "@/components/home/featured-products";
import { Gallery } from "@/components/home/gallery";
import { Hero } from "@/components/home/hero";
import { ModificationShowcase } from "@/components/home/modification-showcase";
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
  getPublicProductCount,
  getReviews,
} from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Onespot Automotive — Motorcycle Accessories & Modifications, Pune" },
  description:
    "Upgrade your ride. Premium motorcycle accessories and precision modifications in Pune, Maharashtra. Built for riders. Made for the road.",
};

export default async function HomePage() {
  const [settings, categories, featured, mods, brands, gallery, reviews, productCount, bikeBrands] = await Promise.all([
    getStoreSettings(),
    getCategories(),
    getFeaturedProducts(8),
    getModifications({ featuredOnly: true }),
    getBrandWall(),
    getGalleryImages(9),
    getReviews({ limit: 6 }),
    getPublicProductCount(),
    getBikeBrands(),
  ]);

  return (
    <>
      <Hero categoryCount={categories.length} productCount={productCount} city={settings.city} state={settings.state} />
      <ShopByBike brands={bikeBrands} />
      <CategoryGrid categories={categories} />
      <FeaturedProducts products={featured} />
      <ModificationShowcase mods={mods} />
      <WhyChoose />
      <BrandsWeDealIn brands={brands} />
      <Gallery images={gallery} />
      <Reviews reviews={reviews} />
      <CtaBand whatsappNumber={settings.whatsappNumber} />
    </>
  );
}
