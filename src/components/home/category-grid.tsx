import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Chip } from "@/components/shared/chip";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { categoryImagePosition } from "@/lib/category-image";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CategoryDTO } from "@/types";

const MAX_TILES = 6;

// one lead tile, two beside it, three below; on phones: one wide, two halves, one wide, two halves
const MOSAIC = [
  "col-span-2 aspect-[4/5] sm:aspect-[16/10] lg:col-span-7 lg:row-span-2 lg:aspect-auto",
  "aspect-[4/5] sm:aspect-[4/3] lg:col-span-5 lg:aspect-auto",
  "aspect-[4/5] sm:aspect-[4/3] lg:col-span-5 lg:aspect-auto",
  "col-span-2 aspect-[16/10] lg:col-span-4 lg:aspect-auto",
  "aspect-[4/5] sm:aspect-[4/3] lg:col-span-4 lg:aspect-auto",
  "aspect-[4/5] sm:aspect-[4/3] lg:col-span-4 lg:aspect-auto",
];
const EVEN = "aspect-[4/5] sm:aspect-[4/3] lg:col-span-4 lg:aspect-auto";

/** Main categories from the database. Those with products lead; the ones that do not get a tile follow as chips. */
export function CategoryGrid({ categories }: { categories: CategoryDTO[] }) {
  if (categories.length === 0) return null;
  // stable sort: the admin's display order is kept within both groups
  const ordered = [...categories].sort((a, b) => Number(b.productCount > 0) - Number(a.productCount > 0));
  const tiles = ordered.slice(0, MAX_TILES);
  const more = ordered.slice(MAX_TILES);
  const mosaic = tiles.length === MAX_TILES;
  return (
    <Section id="categories" aria-labelledby="categories-title" className="scroll-mt-20">
      <Reveal>
        <SectionHeading
          id="categories-title"
          eyebrow="Shop by category"
          title="Gear for every mile"
          description="Start with the part of the bike, or the part of the ride, you want to improve."
          action={{ href: "/categories", label: "All categories" }}
        />
      </Reveal>
      <ul className="mt-10 grid grid-cols-2 gap-3 sm:mt-14 sm:gap-4 lg:auto-rows-[17.5rem] lg:grid-cols-12">
        {tiles.map((c, i) => {
          const lead = mosaic && i === 0;
          return (
            <li key={c.id} className={mosaic ? MOSAIC[i] : EVEN}>
              <Reveal delay={(i % 3) * 0.06} className="h-full">
                <Link
                  href={`/categories/${c.slug}`}
                  className="group relative isolate flex h-full flex-col justify-end overflow-hidden rounded-card border border-line bg-surface p-4 transition-colors duration-300 hover:border-line-strong sm:p-6"
                >
                  {c.imageUrl && (
                    <Image
                      src={imageUrl(c.imageUrl, lead ? 1600 : 1000)}
                      alt=""
                      fill
                      sizes={lead ? "(min-width: 1440px) 780px, (min-width: 1024px) 56vw, 100vw" : "(min-width: 1440px) 560px, (min-width: 1024px) 40vw, 60vw"}
                      className={cn(
                        "-z-20 object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]",
                        categoryImagePosition(c.slug),
                      )}
                    />
                  )}
                  <div aria-hidden="true" className="scrim-bottom absolute inset-0 -z-10" />
                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className={lead ? "display type-h2" : "type-h3 leading-tight"}>{c.name}</h3>
                      {c.tagline && <p className={cn("type-small mt-1.5 text-white/80", !lead && "hidden sm:block")}>{c.tagline}</p>}
                      {c.productCount > 0 && (
                        <p className="type-label mt-2 tabular-nums text-white">
                          {c.productCount} {c.productCount === 1 ? "product" : "products"}
                        </p>
                      )}
                    </div>
                    <ArrowUpRight
                      className="hidden size-6 shrink-0 text-white/70 transition duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand sm:block"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </Reveal>
            </li>
          );
        })}
      </ul>
      {more.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center sm:gap-5">
          <p className="type-label shrink-0 text-text-muted">More categories</p>
          <ul className="flex flex-wrap gap-2.5">
            {more.map((c) => (
              <li key={c.id}>
                <Chip href={`/categories/${c.slug}`} count={c.productCount > 0 ? c.productCount : undefined}>
                  {c.name}
                </Chip>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}
