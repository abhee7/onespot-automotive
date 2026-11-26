import Image from "next/image";
import Link from "next/link";
import { BikeSelector } from "@/components/bike/bike-selector";
import { Reveal } from "@/components/shared/reveal";
import { imageUrl } from "@/lib/format";
import type { BikeBrandDTO } from "@/types";
import { GarageCard } from "./garage-card";

const FALLBACK = "https://images.unsplash.com/photo-1589635076932-d3e65ddbb7f6";

export function ShopByBike({ brands }: { brands: BikeBrandDTO[] }) {
  if (brands.length === 0) return null;
  const bg = brands.flatMap((b) => b.models).find((m) => m.imageUrl)?.imageUrl ?? FALLBACK;
  return (
    <section aria-labelledby="shop-by-bike-title" className="relative isolate overflow-hidden border-t border-line py-20 sm:py-28">
      <Image src={imageUrl(bg, 2000)} alt="" fill sizes="100vw" className="-z-20 object-cover opacity-35" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-ink via-ink/70 to-ink" />
      <div className="container-x">
        <Reveal>
          <p className="eyebrow mb-4">Shop by bike</p>
          <h2 id="shop-by-bike-title" className="display text-4xl sm:text-5xl lg:text-7xl">
            Your bike. <span className="text-brand">Your style.</span>
          </h2>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75">Find accessories made specifically for your machine.</p>
        </Reveal>

        <Reveal delay={0.05} className="mt-10">
          <BikeSelector brands={brands} variant="hero" />
          <GarageCard brands={brands} />
        </Reveal>

        <Reveal delay={0.1} className="mt-8">
          <ul className="flex flex-wrap gap-2" aria-label="Browse by brand">
            {brands.map((b) => (
              <li key={b.slug}>
                <Link
                  href={`/shop-by-bike/${b.slug}`}
                  className="inline-flex h-9 items-center rounded-sm border border-white/25 bg-ink/50 px-3 font-heading text-xs font-semibold uppercase tracking-[0.14em] backdrop-blur-sm transition-colors hover:border-brand hover:text-brand"
                >
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-text-muted">Fitment shown is sample data — confirm with Onespot before purchase.</p>
        </Reveal>
      </div>
    </section>
  );
}
