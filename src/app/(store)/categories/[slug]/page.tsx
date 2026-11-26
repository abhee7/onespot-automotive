import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { ShopBrowser } from "@/components/shop/shop-browser";
import { imageUrl } from "@/lib/format";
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
  const others = (await getCategories()).filter((c) => c.slug !== slug);

  return (
    <>
      <PageHeader
        eyebrow={category.tagline ?? "Category"}
        title={category.name}
        description={category.description ?? undefined}
        image={category.imageUrl}
        breadcrumbs={[{ label: "Categories", href: "/categories" }, { label: category.name }]}
      />
      <ShopBrowser basePath={`/categories/${slug}`} searchParams={sp} lockCategory={slug} />
      <section aria-label="Other categories" className="border-t border-line bg-surface/40 py-14">
        <div className="container-x">
          <p className="eyebrow mb-6">More categories</p>
          <ul className="flex flex-wrap gap-2">
            {others.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/categories/${c.slug}`}
                  className="inline-flex h-10 items-center rounded-sm border border-line px-4 font-heading text-xs font-semibold uppercase tracking-[0.14em] transition-colors hover:border-brand hover:text-brand"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
