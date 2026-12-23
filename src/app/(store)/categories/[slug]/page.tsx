import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EcuCollectionCards } from "@/components/ecu/collection-cards";
import { Chip } from "@/components/shared/chip";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { NothingListed } from "@/components/shop/nothing-listed";
import { ShopBrowser } from "@/components/shop/shop-browser";
import { SubcategoryLinks } from "@/components/shop/subcategory-links";
import { ECU_CATEGORY } from "@/lib/ecu/families";
import { imageUrl } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { getCategories, getCategoryBySlug } from "@/services/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found" };
  const description = category.description ?? category.tagline ?? `Shop ${category.name} at Onespot Automotive.`;
  return {
    title: category.name,
    description,
    openGraph: category.imageUrl ? { title: category.name, description, images: [imageUrl(category.imageUrl, 1200)] } : undefined,
  };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  const [categories, settings] = await Promise.all([getCategories(), getStoreSettings()]);
  const others = categories.filter((c) => c.slug !== slug);
  const stocked = others.filter((c) => c.productCount > 0);
  // true on "ECU & Fuel Management" itself and on the main category it belongs to
  const showsEcu = [category, ...category.children].some((c) => c.slug === ECU_CATEGORY.slug);

  return (
    <>
      <PageHeader
        eyebrow={category.tagline ?? "Category"}
        title={category.name}
        description={category.description ?? undefined}
        image={category.imageUrl}
        breadcrumbs={[
          { label: "Categories", href: "/categories" },
          ...(category.parent ? [{ label: category.parent.name, href: `/categories/${category.parent.slug}` }] : []),
          { label: category.name },
        ]}
      />
      <SubcategoryLinks category={category} />
      {showsEcu && <EcuCollectionCards />}
      <ShopBrowser
        basePath={`/categories/${slug}`}
        searchParams={sp}
        lockCategory={slug}
        emptyFallback={
          <NothingListed
            title={`No products listed in ${category.name} yet`}
            text="We have nothing in this category online at the moment. Tell us your motorcycle and what you are looking for, and we will check availability and price for you."
            whatsappNumber={settings.whatsappNumber}
            whatsappMessage={`Hi Onespot, I'm looking for something from ${category.name}. What do you have available?`}
            linksTitle="In the online shop now"
            links={stocked.map((c) => ({ href: `/categories/${c.slug}`, label: c.name, count: c.productCount }))}
          />
        }
      />
      <Section tone="ink-2" space="sm" divided aria-labelledby="other-categories">
        <h2 id="other-categories" className="type-h3">
          More categories
        </h2>
        <ul className="mt-6 flex flex-wrap gap-2.5">
          {others.map((c) => (
            <li key={c.id}>
              <Chip href={`/categories/${c.slug}`} count={c.productCount > 0 ? c.productCount : undefined}>
                {c.name}
              </Chip>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
