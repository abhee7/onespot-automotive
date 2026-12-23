"use client";

import Link from "next/link";
import { GitCompareArrows, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCompare } from "@/lib/stores/compare";
import { compareHref } from "./compare-query";

/** Takes a product out of the page (its URL) and out of the saved selection. */
export function RemoveFromCompare({ slug, name, rest }: { slug: string; name: string; rest: string[] }) {
  const remove = useCompare((s) => s.remove);
  return (
    <Button asChild variant="glass" size="icon-touch" className="absolute right-1.5 top-1.5 z-10 rounded-full bg-ink/85">
      <Link href={compareHref(rest)} scroll={false} onClick={() => remove(slug)} aria-label={`Remove ${name} from this comparison`}>
        <X aria-hidden="true" />
      </Link>
    </Button>
  );
}

/** On an empty /compare: the way back to the products saved on this device, if there are enough of them. */
export function OpenSavedComparison() {
  const hydrated = useHydrated();
  const items = useCompare((s) => s.items);
  if (!hydrated || items.length < 2) return null;
  return (
    <Button asChild variant="surface" size="lg">
      <Link href={compareHref(items.map((i) => i.slug))}>
        <GitCompareArrows data-icon="inline-start" />
        Compare your {items.length} selected products
      </Link>
    </Button>
  );
}
