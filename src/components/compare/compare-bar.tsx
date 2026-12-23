"use client";

import Image from "next/image";
import Link from "next/link";
import { GitCompareArrows, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { imageUrl } from "@/lib/format";
import { useCompare } from "@/lib/stores/compare";
import { cn } from "@/lib/utils";
import { compareHref, MAX_COMPARE } from "./compare-query";
import { useFooterVisible } from "./use-footer-visible";

/** Slim bar at the bottom of the shop pages while products are picked for comparison. Renders nothing otherwise. */
export function CompareBar({ className }: { className?: string }) {
  const hydrated = useHydrated();
  const items = useCompare((s) => s.items);
  const remove = useCompare((s) => s.remove);
  const clear = useCompare((s) => s.clear);
  const shown = hydrated && items.length > 0;
  const footerVisible = useFooterVisible(shown);
  if (!shown) return null;

  const ready = items.length > 1;
  return (
    <section
      aria-label="Products to compare"
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-line-strong bg-ink-2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md transition-[transform,visibility] duration-300 ease-out-expo",
        footerVisible && "invisible translate-y-full",
        className,
      )}
    >
      <div className="container-x flex items-center gap-3 py-2.5 sm:gap-6">
        <p className="hidden shrink-0 font-heading text-sm font-medium lg:block">
          Compare{" "}
          <span className="tabular-nums text-text-muted">
            {items.length} of {MAX_COMPARE}
          </span>
        </p>
        <ul className="flex min-w-0 flex-1 gap-2 sm:gap-3">
          {items.map((i) => (
            <li key={i.id} className="flex min-w-0 items-center gap-2.5 rounded-lg border border-line bg-surface sm:max-w-64 sm:flex-1">
              <button
                type="button"
                onClick={() => remove(i.slug)}
                aria-label={`Remove ${i.name} from comparison`}
                className="group/x relative size-11 shrink-0 overflow-hidden rounded-lg bg-(--plinth)"
              >
                {i.image && <Image src={imageUrl(i.image, 160)} alt="" fill sizes="44px" className="object-contain mix-blend-multiply" />}
                <span className="absolute inset-0 flex items-center justify-center bg-ink/35 text-white transition-colors group-hover/x:bg-ink/75">
                  <X className="size-4 drop-shadow" aria-hidden="true" />
                </span>
              </button>
              <Link href={`/products/${i.slug}`} className="hidden min-w-0 truncate pr-3 text-sm hover:text-brand sm:block">
                {i.name}
              </Link>
            </li>
          ))}
        </ul>
        <Button type="button" variant="ghost" size="lg" className="max-sm:hidden" onClick={clear}>
          Clear
        </Button>
        {ready ? (
          <Button asChild variant="surface" size="lg">
            <Link href={compareHref(items.map((i) => i.slug))}>
              <GitCompareArrows data-icon="inline-start" />
              Compare {items.length}
              <span className="sr-only"> products</span>
            </Link>
          </Button>
        ) : (
          <p className="max-w-36 text-right text-[0.8125rem] leading-5 text-text-muted sm:max-w-none">Add one more to compare</p>
        )}
      </div>
    </section>
  );
}
