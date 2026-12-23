"use client";

import { useState } from "react";
import { BadgeCheck, Bike, CircleSlash } from "lucide-react";
import { ArrowLink } from "@/components/shared/arrow-link";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { bikeHref, selectActiveBike, useGarage } from "@/lib/stores/garage";
import type { BikeBrandDTO, FitmentDTO } from "@/types";
import { BikeSelector } from "./bike-selector";
import { findFit } from "./fit";

type Props = {
  fitment: FitmentDTO[];
  brands: BikeBrandDTO[];
  productId: string;
  productName: string;
  whatsappNumber: string | null;
};

/** CHECK FITMENT: compares the active garage bike (or a freshly chosen one) with the product's fitment list. */
export function FitmentCheck({ fitment, brands, productId, productName, whatsappNumber }: Props) {
  const hydrated = useHydrated();
  const stored = useGarage(selectActiveBike);
  const bike = hydrated ? stored : null;
  const [changing, setChanging] = useState(false);

  const match = bike ? findFit(fitment, bike.motorcycleSlug, bike.year) : null;
  const label = bike ? `${bike.brandName} ${bike.model} ${bike.year}` : "";

  return (
    <div className="card-surface p-5 sm:p-7">
      <h3 className="type-h3">Check fitment</h3>
      <p className="type-small mt-1.5 text-text-muted">Always confirm fitment with Onespot before ordering.</p>

      {bike && !changing ? (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-line py-3">
            <p className="min-w-0">
              <span className="type-label block text-text-muted">Your bike</span>
              <span className="type-h4">{label}</span>
            </p>
            <Button type="button" variant="surface" size="lg" onClick={() => setChanging(true)}>
              Change
              <span className="sr-only"> motorcycle</span>
            </Button>
          </div>
          <div aria-live="polite" className="mt-5">
            {match ? (
              <p className="flex items-start gap-3 text-[0.9375rem] leading-relaxed">
                {match.verified ? (
                  <BadgeCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Bike className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
                )}
                <span>
                  {/* an unverified row is only a listing: never called compatible */}
                  Listed {match.verified && "as compatible with"}
                  {!match.verified && "for"} your {bike.model} {bike.year}
                  {match.verified ? " (verified fitment)" : <span className="block text-sm text-text-muted">Unverified fitment — confirm with Onespot</span>}
                </span>
              </p>
            ) : (
              <>
                <p className="flex items-start gap-3 text-[0.9375rem] leading-relaxed">
                  <CircleSlash className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
                  This product is not listed as compatible with your selected motorcycle.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <WhatsAppButton
                    whatsappNumber={whatsappNumber}
                    productId={productId}
                    message={`Hi Onespot, can you confirm whether ${productName} will fit my ${label}?`}
                    label="Ask Onespot on WhatsApp"
                    variant="surface"
                    size="lg"
                  />
                  <ArrowLink href={bikeHref(bike)}>See accessories for your {bike.model}</ArrowLink>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6">
          <BikeSelector
            brands={brands}
            variant="compact"
            navigate={false}
            submitLabel="Check fitment"
            onSelect={() => setChanging(false)}
          />
          <p className="mt-4 text-[0.8125rem] leading-5 text-text-muted">Your motorcycle is saved to My Garage on this device.</p>
        </div>
      )}
    </div>
  );
}
