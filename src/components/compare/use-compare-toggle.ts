"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCompare } from "@/lib/stores/compare";
import type { ProductCardDTO } from "@/types";
import { compareHref, MAX_COMPARE } from "./compare-query";

/** Compare state of one product, plus the toggle with its messages. Used by the card and the product page. */
export function useCompareToggle(product: Pick<ProductCardDTO, "id" | "slug" | "name" | "image">) {
  const router = useRouter();
  const hydrated = useHydrated();
  const listed = useCompare((s) => s.items.some((i) => i.id === product.id));
  const toggle = useCompare((s) => s.toggle);

  // at the top: the default corner is where the compare bar has its own "Compare" button
  const position = "top-center";

  function onToggle() {
    const result = toggle({ id: product.id, slug: product.slug, name: product.name, image: product.image?.url ?? null });
    const { items } = useCompare.getState();
    const open = { label: "Compare", onClick: () => router.push(compareHref(items.map((i) => i.slug))) };
    if (result === "full") {
      toast(`You can compare ${MAX_COMPARE} products at a time`, { description: "Remove one to add another.", action: open, position });
    } else if (result === "added") {
      toast(`Added to comparison (${items.length} of ${MAX_COMPARE})`, { description: product.name, action: items.length > 1 ? open : undefined, position });
    } else {
      toast("Removed from comparison", { description: product.name, position });
    }
  }

  return { active: hydrated && listed, onToggle };
}
