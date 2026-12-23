"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Repeat, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { buildHref } from "@/components/build/build-href";
import { useReturnFocus } from "@/components/shared/use-return-focus";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useHydrated } from "@/hooks/use-hydrated";
import { bikeHref, garageBikeId, useGarage } from "@/lib/stores/garage";
import type { BikeBrandDTO, BikeSelectionDTO } from "@/types";
import { BikeSelector } from "./bike-selector";

type Props = {
  selection: BikeSelectionDTO;
  brands: BikeBrandDTO[];
  /** "build" keeps the rider on Build Your Bike when the motorcycle is changed. */
  target?: "listing" | "build";
};

/** Save, change and remove the selected motorcycle. Everything is kept in My Garage on this device. */
export function BikeActions({ selection, brands, target = "listing" }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { brand, model, year } = selection;
  const id = garageBikeId(model.slug, year);
  const saved = useGarage((s) => s.bikes.some((b) => b.id === id));
  const save = useGarage((s) => s.save);
  const remove = useGarage((s) => s.remove);
  const [open, setOpen] = useState(false);
  const returnFocus = useReturnFocus();
  const isSaved = hydrated && saved;
  const label = `${brand.name} ${model.model} ${year}`;

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {isSaved ? (
          <span role="status" className="inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong px-4 font-heading text-sm font-medium">
            <Check className="size-4 text-success" aria-hidden="true" />
            Saved in My Garage
          </span>
        ) : (
          <Button
            type="button"
            variant="brand"
            size="lg"
            onClick={() => {
              save({
                motorcycleSlug: model.slug,
                brandName: brand.name,
                brandSlug: brand.slug,
                model: model.model,
                modelSlug: model.modelSlug,
                year,
                imageUrl: model.imageUrl,
              });
              toast.success("Saved to My Garage", { description: `${label}. Kept on this device.` });
            }}
          >
            <Bookmark data-icon="inline-start" />
            Save to My Garage
          </Button>
        )}
        <Button type="button" variant="outline-light" size="lg" onClick={() => setOpen(true)}>
          <Repeat data-icon="inline-start" />
          Change bike
        </Button>
        {isSaved && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            onClick={() => {
              remove(id);
              toast("Removed from My Garage", { description: label });
            }}
          >
            <Trash2 data-icon="inline-start" />
            Remove
            <span className="sr-only"> {label} from My Garage</span>
          </Button>
        )}
      </div>
      <p className="mt-3 text-[0.8125rem] leading-5 text-text-muted">My Garage is saved on this device only.</p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent {...returnFocus} className="max-w-[calc(100%-2rem)] rounded-lg bg-ink-2 p-6 sm:max-w-md sm:p-8">
          <DialogHeader>
            <DialogTitle className="type-h3">Change bike</DialogTitle>
            <DialogDescription className="text-[0.9375rem] leading-relaxed">Choose another motorcycle to see the accessories listed for it.</DialogDescription>
          </DialogHeader>
          <BikeSelector
            brands={brands}
            variant="compact"
            initial={{ brandSlug: brand.slug, modelSlug: model.modelSlug, year }}
            navigate={false}
            submitLabel="Use this bike"
            onSelect={(bike) => {
              setOpen(false);
              router.push(target === "build" ? buildHref(bike) : bikeHref(bike));
            }}
            className="mt-2"
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
