import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Reveal } from "@/components/shared/reveal";
import { categoryImagePosition } from "@/lib/category-image";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCategories } from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categories",
  description: "Explore every Onespot Automotive category: helmets, riding gear, protection, exhausts, luggage, lighting and more.",
};

export default async function CategoriesPage() {
  const categories = await getCategories();
  return (
    <>
      <PageHeader
        eyebrow="Browse by category"
        title="Categories"
        description="Everything a rider needs, organised by the job it does."
        breadcrumbs={[{ label: "Categories" }]}
      />
      <section aria-label="All categories" className="container-x py-14 sm:py-20">
        <ul className="grid gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-2">
          {categories.map((c, i) => (
            <li key={c.id} className="bg-ink">
              <Reveal delay={(i % 2) * 0.05} className="h-full">
                <Link
                  href={`/categories/${c.slug}`}
                  className="group grid h-full grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
                >
                  <div className="relative min-h-56 overflow-hidden bg-surface">
                    {c.imageUrl && (
                      <Image
                        src={imageUrl(c.imageUrl, 800)}
                        alt=""
                        fill
                        sizes="(min-width: 768px) 20vw, 40vw"
                        className={cn(
                          "object-cover opacity-80 transition duration-700 ease-out group-hover:scale-[1.04] group-hover:opacity-100",
                          categoryImagePosition(c.slug),
                        )}
                      />
                    )}
                  </div>
                  <div className="flex flex-col justify-between gap-6 p-5 sm:p-8">
                    <div>
                      <p className="eyebrow">
                        <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                      </p>
                      <h2 className="display mt-4 text-2xl sm:text-3xl">{c.name}</h2>
                      {c.tagline && <p className="mt-2 font-heading text-xs uppercase tracking-[0.14em] text-text-muted">{c.tagline}</p>}
                      {c.description && <p className="mt-4 line-clamp-4 text-sm leading-relaxed text-text-muted">{c.description}</p>}
                    </div>
                    <div className="flex items-center justify-between border-t border-line pt-4 text-xs">
                      <span className="tabular-nums text-text-muted">
                        {c.productCount} {c.productCount === 1 ? "product" : "products"}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-heading font-semibold uppercase tracking-[0.16em] transition-colors group-hover:text-brand">
                        Explore <ArrowUpRight className="size-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
