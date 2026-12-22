import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { categoryImagePosition } from "@/lib/category-image";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CategoryDTO } from "@/types";

/** Links to the active subcategories of a main category. Renders nothing when there are none. */
export function SubcategoryLinks({ category }: { category: CategoryDTO }) {
  if (category.children.length === 0) return null;
  return (
    <section aria-labelledby="subcategories-title" className="border-b border-line py-10 sm:py-14">
      <div className="container-x">
        <h2 id="subcategories-title" className="eyebrow mb-6">
          Shop within {category.name}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {category.children.map((c) => (
            <li key={c.id}>
              <Link
                href={`/categories/${c.slug}`}
                className="group flex h-full overflow-hidden rounded-md border border-line bg-surface transition-colors hover:border-brand"
              >
                {c.imageUrl && (
                  <div className="relative w-28 shrink-0 overflow-hidden">
                    <Image
                      src={imageUrl(c.imageUrl, 400)}
                      alt=""
                      fill
                      sizes="112px"
                      className={cn("object-cover opacity-80 transition duration-700 ease-out group-hover:opacity-100", categoryImagePosition(c.slug))}
                    />
                  </div>
                )}
                <div className="flex min-w-0 flex-1 items-end justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <h3 className="font-heading text-lg font-bold uppercase leading-tight tracking-tight">{c.name}</h3>
                    {c.tagline && <p className="mt-2 text-sm text-text-muted">{c.tagline}</p>}
                    <p className="mt-3 text-xs tabular-nums text-text-muted">
                      {c.productCount} {c.productCount === 1 ? "product" : "products"}
                    </p>
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 transition-colors group-hover:text-brand" aria-hidden="true" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
