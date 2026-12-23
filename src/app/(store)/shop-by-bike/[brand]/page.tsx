import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModelCard } from "@/components/bike/model-card";
import { Chip } from "@/components/shared/chip";
import { PageHeader } from "@/components/shared/page-header";
import { cn } from "@/lib/utils";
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

/** Which tiles span two of the three columns, so the last row is always full. */
const isWide = (i: number, n: number) => (n % 3 === 2 && i === 0) || (n % 3 === 1 && (i === 0 || i === n - 1));

export default async function BikeBrandPage({ params }: PageProps<"/shop-by-bike/[brand]">) {
  const { brand } = await params;
  const brands = await getBikeBrands();
  const b = brands.find((x) => x.slug === brand);
  if (!b) notFound();
  const n = b.models.length;
  const withParts = b.models.filter((m) => m.productCount > 0).length;
  // the models with the most to show come first
  const models = [...b.models].sort((x, y) => y.productCount - x.productCount);

  return (
    <>
      <PageHeader
        eyebrow={b.country ?? "Shop by bike"}
        title={`${b.name} accessories`}
        description={`${n} ${n === 1 ? "model" : "models"}, ${withParts} with products listed. Choose your model, then its year.`}
        breadcrumbs={[{ label: "Shop by bike", href: "/shop-by-bike" }, { label: b.name }]}
      />
      <section aria-label={`${b.name} models`} className="container-x section-y-sm">
        <h2 className="sr-only">Models</h2>
        <ul className={cn("grid gap-4 sm:gap-5", n > 1 && "sm:grid-cols-2 lg:grid-cols-3")}>
          {models.map((m, i) => (
            <li key={m.slug} className={cn("min-w-0", n > 1 && isWide(i, n) && "lg:col-span-2", n === 1 && "max-w-4xl")}>
              <ModelCard brand={b} model={m} lead={n === 1 || isWide(i, n)} preload={i === 0} />
            </li>
          ))}
        </ul>
        <p className="type-small mt-6 max-w-2xl text-text-muted">
          Photos are illustrative and may not show the exact model. Always confirm fitment with Onespot before purchase.
        </p>
      </section>
      <nav aria-label="Other manufacturers" className="border-t border-line bg-ink-2">
        <div className="container-x py-10 sm:py-14">
          <h2 className="type-h4">Other manufacturers</h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {brands
              .filter((x) => x.slug !== b.slug)
              .map((x) => (
                <li key={x.slug}>
                  <Chip href={`/shop-by-bike/${x.slug}`}>{x.name}</Chip>
                </li>
              ))}
          </ul>
        </div>
      </nav>
    </>
  );
}
