import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandLogoGrid } from "@/components/brand/brand-logo-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { productCountLabel } from "@/components/shop/product-count";
import { getStoreSettings } from "@/lib/settings";
import { getBrands } from "@/services/catalog";
import type { BrandDTO } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Brands we deal in",
  description: "Riding gear, helmets, lighting, protection and performance brands available at Onespot Automotive, Pune.",
};

/** A brand whose products are in the online shop. A brand without a logo gets its name on the plate instead. */
function BrandFeature({ brand: b, preload }: { brand: BrandDTO; preload: boolean }) {
  return (
    <article className="group card-surface card-link relative flex h-full flex-col overflow-hidden sm:flex-row">
      <div className="relative flex h-44 shrink-0 items-center justify-center bg-white sm:h-auto sm:min-h-60 sm:w-[42%]">
        {b.logoUrl ? (
          <div className="relative h-[56%] w-[70%]">
            <Image
              src={b.logoUrl}
              alt={`${b.name} logo`}
              fill
              preload={preload}
              sizes="(min-width: 1024px) 260px, (min-width: 640px) 30vw, 70vw"
              className="object-contain transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]"
            />
          </div>
        ) : (
          <p aria-hidden="true" className="display px-6 text-center text-3xl text-ink">
            {b.name}
          </p>
        )}
      </div>
      <div className="flex flex-1 flex-col p-6 sm:p-8">
        {b.country && <p className="text-sm text-text-muted">{b.country}</p>}
        <h3 className="type-h3 mt-1">
          <Link href={`/brands/${b.slug}`} className="after:absolute after:inset-0 after:rounded-card">
            {b.name}
          </Link>
        </h3>
        {b.description && <p className="mt-3 line-clamp-4 text-[0.9375rem] leading-relaxed text-text-muted">{b.description}</p>}
        <p className="mt-auto flex items-center justify-between gap-4 pt-6 text-sm font-medium tabular-nums">
          {productCountLabel(b.productCount)}
          <ArrowRight
            className="size-5 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
            aria-hidden="true"
          />
        </p>
      </div>
    </article>
  );
}

export default async function BrandsPage() {
  const [brands, settings] = await Promise.all([getBrands(), getStoreSettings()]);
  const stocked = brands.filter((b) => b.productCount > 0);
  // real brands with a logo that have nothing in the online shop yet
  const wall = brands.filter((b) => b.productCount === 0 && !b.isSample && !!b.logoUrl);

  return (
    <>
      <PageHeader
        eyebrow="Brands"
        title="Brands we deal in"
        description="Helmets, riding gear, lighting, protection, communication and performance. Select a brand to see what we carry."
        breadcrumbs={[{ label: "Brands" }]}
      />

      {stocked.length > 0 && (
        <Section space="sm" aria-labelledby="stocked-brands">
          <h2 id="stocked-brands" className="type-h3">
            In the online shop
          </h2>
          <ul className="mt-6 grid gap-4 sm:gap-5 lg:grid-cols-2">
            {stocked.map((b, i) => (
              <li key={b.id}>
                <BrandFeature brand={b} preload={i === 0} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {wall.length > 0 && (
        <Section tone="ink-2" divided aria-labelledby="brand-wall">
          <SectionHeading
            id="brand-wall"
            title={stocked.length > 0 ? "More brands we deal in" : "Our brands"}
            description="Not listed online yet. Tell us the model you are after and we will check price and availability."
          />
          <div className="mt-10 sm:mt-14">
            <BrandLogoGrid brands={wall} showNames />
          </div>
          <div className="mt-12">
            <WhatsAppButton
              whatsappNumber={settings.whatsappNumber}
              message="Hi Onespot Automotive, I'm looking for a product from one of your brands. Can you help?"
              label="Ask about a brand"
              variant="outline-light"
            />
          </div>
        </Section>
      )}

      {stocked.length === 0 && wall.length === 0 && (
        <Section space="sm" aria-label="Brands">
          <EmptyState
            as="h2"
            title="Brand logos are being added"
            description="Please check back soon, or ask us about the brand you want."
            action={{ href: "/contact", label: "Contact us" }}
          />
        </Section>
      )}
    </>
  );
}
