import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { categoryImagePosition } from "@/lib/category-image";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CategoryDTO } from "@/types";

// Editorial 12-col rhythm, repeating every 5 tiles → 10 categories = 2 rows of the pattern.
const SPANS = [
  "lg:col-span-6 lg:row-span-2 aspect-[4/5] lg:aspect-auto",
  "lg:col-span-3 aspect-[4/3] lg:aspect-auto",
  "lg:col-span-3 aspect-[4/3] lg:aspect-auto",
  "lg:col-span-3 aspect-[4/3] lg:aspect-auto",
  "lg:col-span-3 aspect-[4/3] lg:aspect-auto",
];

export function CategoryGrid({ categories }: { categories: CategoryDTO[] }) {
  return (
    <section id="categories" aria-label="Categories" className="scroll-mt-20 py-20 sm:py-28">
      <div className="container-x">
        <Reveal>
          <SectionHeading
            eyebrow="Shop by category"
            title="Gear for every mile"
            description="From crash protection to touring luggage — ten categories, curated for the way you ride."
            action={{ href: "/categories", label: "All categories" }}
          />
        </Reveal>
        <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-flow-dense lg:grid-cols-12 lg:auto-rows-[minmax(220px,1fr)]">
          {categories.map((c, i) => {
            const big = i % 5 === 0;
            return (
              <Reveal key={c.id} delay={(i % 4) * 0.05} className={cn("relative", big && "col-span-2", SPANS[i % 5])}>
                <Link
                  href={`/categories/${c.slug}`}
                  className="group absolute inset-0 overflow-hidden rounded-md border border-line bg-surface"
                >
                  {c.imageUrl && (
                    <Image
                      src={imageUrl(c.imageUrl, big ? 1200 : 700)}
                      alt=""
                      fill
                      sizes={big ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"}
                      className={cn("object-cover transition duration-700 ease-out group-hover:scale-[1.04]", categoryImagePosition(c.slug))}
                    />
                  )}
                  <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-ink/10 transition-colors group-hover:from-ink/80" />
                  <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
                    <span className="font-heading text-[11px] font-medium tracking-[0.2em] text-white/70">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <h3
                          className={cn(
                            "font-heading font-bold uppercase leading-none tracking-tight",
                            big ? "text-3xl sm:text-5xl" : "text-lg sm:text-2xl",
                          )}
                        >
                          {c.name}
                        </h3>
                        <p className="mt-2 text-xs text-white/70">
                          {c.productCount} {c.productCount === 1 ? "product" : "products"}
                        </p>
                      </div>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-sm border border-white/30 text-white transition-all duration-300 group-hover:border-brand group-hover:bg-brand group-hover:text-ink">
                        <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </div>
                  </div>
                  <span className="sr-only">View {c.name}</span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

