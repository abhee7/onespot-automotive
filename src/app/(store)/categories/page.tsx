import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Chip } from "@/components/shared/chip";
import { MediaFrame } from "@/components/shared/media-frame";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { productCountLabel } from "@/components/shop/product-count";
import { categoryImagePosition } from "@/lib/category-image";
import { getStoreSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { getCategories } from "@/services/catalog";
import type { CategoryDTO } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categories",
  description: "Explore every Onespot Automotive category: helmets, riding gear, protection, exhausts, luggage, lighting and more.",
};

const overlayLink = "after:absolute after:inset-0 after:rounded-card";

/** Photo tile for a category with products. The first two on the page are the large ones. */
function CategoryTile({ category: c, large, preload }: { category: CategoryDTO; large: boolean; preload: boolean }) {
  const subs = c.children.filter((s) => s.productCount > 0);
  return (
    <article className="group card-link relative isolate flex h-full min-h-80 flex-col justify-end overflow-hidden rounded-card border border-line shadow-card sm:min-h-96">
      <MediaFrame
        src={c.imageUrl}
        alt=""
        ratio="fill"
        scrim="bottom"
        zoom
        preload={preload}
        sizes={large ? "(min-width: 1024px) 55vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"}
        className="-z-10"
        imageClassName={categoryImagePosition(c.slug)}
      />
      <div className="p-5 sm:p-8">
        <p className="text-sm font-medium tabular-nums text-white/85">{productCountLabel(c.productCount)}</p>
        <h3 className={cn("display mt-2", large ? "type-h2" : "text-2xl sm:text-3xl")}>
          <Link href={`/categories/${c.slug}`} className={overlayLink}>
            {c.name}
          </Link>
        </h3>
        {c.tagline && <p className="mt-3 max-w-md text-[0.9375rem] leading-relaxed text-white/85">{c.tagline}</p>}
        {subs.length > 0 && (
          <ul className="relative z-10 mt-5 flex w-fit flex-wrap gap-2" aria-label={`Within ${c.name}`}>
            {subs.map((s) => (
              <li key={s.id}>
                <Chip href={`/categories/${s.slug}`} count={s.productCount}>
                  {s.name}
                </Chip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export default async function CategoriesPage() {
  const [categories, settings] = await Promise.all([getCategories(), getStoreSettings()]);
  const stocked = categories.filter((c) => c.productCount > 0);
  const unlisted = categories.filter((c) => c.productCount === 0);
  const lead = stocked.slice(0, 2);
  const rest = stocked.slice(2);

  return (
    <>
      <PageHeader
        eyebrow="Browse by category"
        title="Categories"
        description="Everything a rider needs, organised by the job it does."
        breadcrumbs={[{ label: "Categories" }]}
      />

      {stocked.length > 0 && (
        <Section space="sm" aria-labelledby="stocked-title">
          <h2 id="stocked-title" className="sr-only">
            In the online shop
          </h2>
          <ul className={cn("grid gap-4 sm:gap-5", lead.length > 1 && "lg:grid-cols-[1.35fr_1fr]")}>
            {lead.map((c, i) => (
              <li key={c.id} className="lg:min-h-[30rem]">
                <CategoryTile category={c} large preload={i === 0} />
              </li>
            ))}
          </ul>
          {rest.length > 0 && (
            <ul className="mt-4 grid gap-4 sm:mt-5 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {rest.map((c) => (
                <li key={c.id}>
                  <CategoryTile category={c} large={false} preload={false} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {unlisted.length > 0 && (
        <Section tone="ink-2" divided aria-labelledby="unlisted-title">
          <SectionHeading
            id="unlisted-title"
            title={stocked.length > 0 ? "Not listed online yet" : "What we work with"}
            description="We have no products online in these categories at the moment. Tell us what you need and we will check what we can get for your bike."
          />
          <ul className="mt-10 grid gap-x-10 border-t border-line sm:mt-14 md:grid-cols-2">
            {unlisted.map((c) => (
              <li key={c.id} className="group relative flex items-center gap-5 border-b border-line py-5">
                <MediaFrame
                  src={c.imageUrl}
                  alt=""
                  ratio="square"
                  sizes="96px"
                  maxWidth={300}
                  zoom
                  className="w-20 shrink-0 sm:w-24"
                  imageClassName={categoryImagePosition(c.slug)}
                />
                <div className="min-w-0 flex-1">
                  <h3 className="type-h4">
                    <Link href={`/categories/${c.slug}`} className="transition-colors after:absolute after:inset-0 group-hover:text-brand">
                      {c.name}
                    </Link>
                  </h3>
                  {c.tagline && <p className="mt-1 text-[0.9375rem] leading-snug text-text-muted">{c.tagline}</p>}
                </div>
                <ArrowRight
                  className="size-4 shrink-0 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                  aria-hidden="true"
                />
              </li>
            ))}
          </ul>
          <div className="mt-10">
            <WhatsAppButton
              whatsappNumber={settings.whatsappNumber}
              message="Hi Onespot, what accessories do you have available right now?"
              label="Ask on WhatsApp"
              variant="outline-light"
            />
          </div>
        </Section>
      )}
    </>
  );
}
