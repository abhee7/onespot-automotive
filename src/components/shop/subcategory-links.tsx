import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MediaFrame } from "@/components/shared/media-frame";
import { categoryImagePosition } from "@/lib/category-image";
import type { CategoryDTO } from "@/types";
import { productCountLabel } from "./product-count";

/** Links to the active subcategories of a main category. Renders nothing when there are none. */
export function SubcategoryLinks({ category }: { category: CategoryDTO }) {
  if (category.children.length === 0) return null;
  return (
    <section aria-labelledby="subcategories-title" className="border-b border-line bg-ink-2 py-8 sm:py-10">
      <div className="container-x">
        <h2 id="subcategories-title" className="type-h4">
          Shop within {category.name}
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {category.children.map((c) => (
            <li key={c.id} className="group card-surface card-link relative flex items-center gap-4 p-3 pr-5">
              {c.imageUrl && (
                <MediaFrame
                  src={c.imageUrl}
                  alt=""
                  ratio="square"
                  sizes="80px"
                  maxWidth={240}
                  zoom
                  className="w-20 shrink-0"
                  imageClassName={categoryImagePosition(c.slug)}
                />
              )}
              <div className="min-w-0 flex-1 py-1">
                <h3 className="type-h4">
                  <Link href={`/categories/${c.slug}`} className="after:absolute after:inset-0 after:rounded-card">
                    {c.name}
                  </Link>
                </h3>
                <p className="mt-1 text-sm text-text-muted">{productCountLabel(c.productCount)}</p>
              </div>
              <ArrowRight
                className="size-4 shrink-0 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                aria-hidden="true"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
