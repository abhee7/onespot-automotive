import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModelCard } from "@/components/bike/model-card";
import { PageHeader } from "@/components/shared/page-header";
import { getBikeBrands } from "@/services/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/shop-by-bike/[brand]">): Promise<Metadata> {
  const { brand } = await params;
  const b = (await getBikeBrands()).find((x) => x.slug === brand);
  if (!b) return { title: "Brand not found" };
  return {
    title: `${b.name} accessories`,
    description: `Choose your ${b.name} model and year to find accessories selected for your motorcycle.`,
  };
}

export default async function BikeBrandPage({ params }: PageProps<"/shop-by-bike/[brand]">) {
  const { brand } = await params;
  const brands = await getBikeBrands();
  const b = brands.find((x) => x.slug === brand);
  if (!b) notFound();
  const total = b.models.reduce((n, m) => n + m.productCount, 0);

  return (
    <>
      <PageHeader
        eyebrow={b.country ?? "Shop by bike"}
        title={`${b.name} accessories`}
        description={`${b.models.length} ${b.models.length === 1 ? "model" : "models"} · ${total} sample fitment ${total === 1 ? "listing" : "listings"}. Choose your model to see accessories that fit.`}
        breadcrumbs={[{ label: "Shop by bike", href: "/shop-by-bike" }, { label: b.name }]}
      />
      <section aria-label={`${b.name} models`} className="container-x py-14 sm:py-20">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {b.models.map((m) => (
            <li key={m.slug}>
              <ModelCard brand={b} model={m} />
            </li>
          ))}
        </ul>
        <p className="mt-10 text-xs text-text-muted">Fitment shown is sample data. Confirm with Onespot before purchase.</p>
      </section>
    </>
  );
}
