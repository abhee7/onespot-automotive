"use client";

import { useState } from "react";
import { Check, Pencil, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useHydrated } from "@/hooks/use-hydrated";
import { garageBikeId, useGarage } from "@/lib/stores/garage";
import type { BikeBrandDTO, BikeSelectionDTO } from "@/types";
import { BikeSelector } from "./bike-selector";

/** "Save to My Garage" + "Change bike" on the listing hero. */
export function BikeActions({ selection, brands }: { selection: BikeSelectionDTO; brands: BikeBrandDTO[] }) {
  const hydrated = useHydrated();
  const { brand, model, year } = selection;
  const saved = useGarage((s) => s.bikes.some((b) => b.id === garageBikeId(model.slug, year)));
  const save = useGarage((s) => s.save);
  const [open, setOpen] = useState(false);
  const isSaved = hydrated && saved;

  return (
    <div className="flex flex-wrap gap-3">
      <Button
        type="button"
        variant={isSaved ? "outline-light" : "brand"}
        size="lg"
        aria-pressed={isSaved}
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
          toast.success("Saved to My Garage", { description: `${brand.name} ${model.model} ${year}` });
        }}
      >
        {isSaved ? <Check data-icon="inline-start" /> : <Warehouse data-icon="inline-start" />}
        {isSaved ? "Saved in garage" : "Save to My Garage"}
      </Button>
      <Button type="button" variant="outline-light" size="lg" onClick={() => setOpen(true)}>
        <Pencil data-icon="inline-start" />
        Change bike
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] border-line bg-ink p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold uppercase tracking-tight">Change bike</DialogTitle>
            <DialogDescription>Choose another motorcycle to see accessories that fit it.</DialogDescription>
          </DialogHeader>
          <BikeSelector
            brands={brands}
            variant="compact"
            initial={{ brandSlug: brand.slug, modelSlug: model.modelSlug, year }}
            onSelect={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
