"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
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
    <div className="rounded-md border border-line bg-surface p-5 sm:p-6">
      <h3 className="font-heading text-base font-semibold uppercase tracking-tight">Check fitment</h3>
      <p className="mt-1 text-xs text-text-muted">Always confirm fitment with Onespot before ordering.</p>

      {bike && !changing ? (
        <div className="mt-5 space-y-4">
          <p className="text-sm text-text-muted">
            Your bike: <span className="font-medium text-white">{label}</span>{" "}
            <button
              type="button"
              onClick={() => setChanging(true)}
              className="ml-2 font-heading text-xs font-semibold uppercase tracking-[0.14em] text-brand underline-offset-4 hover:underline"
            >
              Change
            </button>
          </p>
          <div aria-live="polite">
            {match ? (
              <p className="flex items-start gap-2 text-sm text-success">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  Listed as compatible with your {bike.model} {bike.year}
                  {match.verified ? (
                    " (verified fitment)"
                  ) : (
                    <span className="block text-xs text-text-muted">Unverified fitment — confirm with Onespot</span>
                  )}
                </span>
              </p>
            ) : (
              <div className="space-y-4">
                <p className="flex items-start gap-2 text-sm text-danger">
                  <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>This product is not listed as compatible with your selected motorcycle.</span>
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <WhatsAppButton
                    whatsappNumber={whatsappNumber}
                    productId={productId}
                    message={`Hi Onespot, can you confirm whether ${productName} will fit my ${label}?`}
                    label="Ask Onespot on WhatsApp"
                    variant="outline"
                    size="lg"
                    className="rounded-md border-line"
                  />
                  <Link href={bikeHref(bike)} className="text-sm underline-offset-4 hover:text-brand hover:underline">
                    See accessories for your {bike.model}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-5 max-w-3xl">
          <BikeSelector
            brands={brands}
            variant="compact"
            navigate={false}
            submitLabel="Check fitment"
            onSelect={() => setChanging(false)}
            className="md:grid-cols-3 [&>button]:md:col-span-3 [&>button]:md:w-auto [&>button]:md:justify-self-start"
          />
        </div>
      )}
    </div>
  );
}
