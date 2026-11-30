import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogoGrid } from "@/components/brand/brand-logo-grid";
import { PageHeader } from "@/components/shared/page-header";
import { getBrands } from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Brands we deal in",
  description: "Riding gear, helmets, lighting, protection and performance brands available at Onespot Automotive, Pune.",
};

export default async function BrandsPage() {
  const brands = await getBrands();
  const wall = brands.filter((b) => !b.isSample && !!b.logoUrl);
  // brands that have public products but no logo yet (so they are not on the wall)
  const onWall = new Set(wall.map((b) => b.id));
  const others = brands.filter((b) => !onWall.has(b.id) && b.productCount > 0);

  return (
    <>
      <PageHeader
        eyebrow="Brands"
        title="Brands we deal in"
        description="Helmets, riding gear, lighting, protection, communication and performance — from names riders trust. Select a brand to see what we carry."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Brands" }]}
      />

      <section aria-label="All brands" className="bg-white py-14 text-ink sm:py-20">
        <div className="container-x">
          {wall.length > 0 ? (
            <BrandLogoGrid brands={wall} showNames priorityCount={6} />
          ) : (
            <p className="py-10 text-center text-neutral-600">Brand logos are being added — please check back soon.</p>
          )}
        </div>
      </section>

      {others.length > 0 ? (
        <section aria-label="More brands in the catalogue" className="border-t border-line py-10">
          <div className="container-x text-sm text-text-muted">
            <p>
              <span className="font-heading text-xs font-semibold uppercase tracking-[0.16em] text-white/70">Also in the catalogue · </span>
              {others.map((b, i) => (
                <span key={b.id}>
                  <Link href={`/brands/${b.slug}`} className="underline-offset-4 hover:text-white hover:underline">
                    {b.name}
                  </Link>
                  {i < others.length - 1 ? ", " : "."}
                </span>
              ))}
            </p>
          </div>
        </section>
      ) : null}
    </>
  );
}
