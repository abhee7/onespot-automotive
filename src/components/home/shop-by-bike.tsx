import Image from "next/image";
import { BikeSelector } from "@/components/bike/bike-selector";
import { BUILD_YOUR_BIKE_PATH } from "@/components/layout/nav-config";
import { ArrowLink } from "@/components/shared/arrow-link";
import { Chip } from "@/components/shared/chip";
import { Reveal } from "@/components/shared/reveal";
import { imageUrl } from "@/lib/format";
import type { BikeBrandDTO } from "@/types";
import { GarageCard } from "./garage-card";

const PHOTO = "https://images.unsplash.com/photo-1608975213589-14e7f23aeab7";

/** Full-bleed band with the bike selector. Listings are "listed for" a bike: fitment is confirmed by Onespot, not here. */
export function ShopByBike({ brands }: { brands: BikeBrandDTO[] }) {
  if (brands.length === 0) return null;
  return (
    <section aria-labelledby="shop-by-bike-title" className="relative isolate overflow-hidden bg-ink">
      <div className="absolute inset-y-0 right-0 -z-10 w-full lg:w-3/5">
        <Image src={imageUrl(PHOTO, 2000)} alt="" fill sizes="(max-width: 1023px) 160vw, 60vw" className="object-cover object-[center_38%]" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-ink via-ink/40 to-ink max-lg:from-ink/80 max-lg:via-ink/60" />
      </div>
      <div aria-hidden="true" className="absolute inset-y-0 left-[calc(40%-2px)] -z-10 hidden w-2/5 bg-gradient-to-r from-ink from-3% to-transparent lg:block" />
      <div className="container-x pb-16 pt-24 sm:pb-24 sm:pt-32 lg:pb-28 lg:pt-44">
        <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow mb-4">Shop by bike</p>
            <h2 id="shop-by-bike-title" className="display type-h1">
              Start with your bike
            </h2>
            <p className="type-lead mt-5 text-white/85">Pick the brand, model and year, and see the parts listed for it.</p>
          </div>
          <ArrowLink href={BUILD_YOUR_BIKE_PATH}>Build your bike, step by step</ArrowLink>
        </Reveal>

        <Reveal delay={0.05} className="mt-10">
          <BikeSelector brands={brands} variant="hero" />
          <GarageCard brands={brands} />
        </Reveal>

        <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between lg:gap-12">
          <ul className="flex flex-wrap gap-2.5" aria-label="Browse by motorcycle brand">
            {brands.map((b) => (
              <li key={b.slug}>
                <Chip href={`/shop-by-bike/${b.slug}`}>{b.name}</Chip>
              </li>
            ))}
          </ul>
          <p className="type-small max-w-sm shrink-0 text-white/80 lg:text-right">
            A listing is not a fitment guarantee. We check fitment with you before you pay.
          </p>
        </div>
      </div>
    </section>
  );
}
