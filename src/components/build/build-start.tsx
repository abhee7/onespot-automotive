"use client";

import { useRouter } from "next/navigation";
import { BikeSelector } from "@/components/bike/bike-selector";
import { GarageStrip } from "@/components/bike/garage-strip";
import type { BikeBrandDTO } from "@/types";
import { buildHref } from "./build-href";

/** First step of Build Your Bike: a saved motorcycle, or a new one that is saved to the garage. */
export function BuildStart({ brands }: { brands: BikeBrandDTO[] }) {
  const router = useRouter();
  return (
    <>
      <BikeSelector
        brands={brands}
        variant="hero"
        navigate={false}
        submitLabel="Start the build"
        onSelect={(bike) => router.push(buildHref(bike))}
        className="max-w-6xl"
      />
      <GarageStrip target="build" />
    </>
  );
}
