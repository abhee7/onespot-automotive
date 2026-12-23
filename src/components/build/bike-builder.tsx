"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, Check, Plus, ShoppingBag, X } from "lucide-react";
import { toast } from "sonner";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { chipClass } from "@/components/shared/chip";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatINR, imageUrl } from "@/lib/format";
import { useBuild } from "@/lib/stores/build";
import { lineKey, useCart } from "@/lib/stores/cart";
import { garageBikeId } from "@/lib/stores/garage";
import { SUPPLIED_TO_ORDER } from "@/lib/supply";
import { cn } from "@/lib/utils";
import type { BuildGroup, BuildItem } from "./types";

const PREVIEW = 6;
const EMPTY: string[] = [];

const STATUS: Record<BuildItem["state"], string> = {
  cart: "In stock",
  options: "Options to choose",
  confirm: SUPPLIED_TO_ORDER,
  out: "Out of stock",
  page: "See its page to order",
};

/** Link shown in the summary for a part the build cannot add to the cart itself. */
const PAGE_ACTION: Record<Exclude<BuildItem["state"], "cart">, string> = {
  options: "Choose an option",
  confirm: "Confirm your motorcycle and order",
  out: "Out of stock: view details",
  page: "View and order",
};

const priceText = (i: BuildItem) => `${i.from ? "From " : ""}${formatINR(i.price)}`;
const statusText = (i: BuildItem) => (i.state === "confirm" && !i.toOrder ? "Confirm your motorcycle first" : STATUS[i.state]);

type Props = { motorcycleSlug: string; year: number; bikeLabel: string; groups: BuildGroup[]; whatsappNumber: string | null };

/** Steps 2 and 3 of Build Your Bike: pick listed parts, see an estimate, put the buyable ones in the cart. */
export function BikeBuilder({ motorcycleSlug, year, bikeLabel, groups, whatsappNumber }: Props) {
  const bikeId = garageBikeId(motorcycleSlug, year);
  const hydrated = useHydrated();
  const stored = useBuild((s) => s.plans[bikeId]) ?? EMPTY;
  const toggle = useBuild((s) => s.toggle);
  const clear = useBuild((s) => s.clear);
  const lines = useCart((s) => s.lines);
  const addToCart = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);

  const all = new Map(groups.flatMap((g) => g.items).map((i) => [i.id, i]));
  // ids of products that are no longer listed for the bike are ignored
  const chosen = hydrated ? stored.flatMap((id) => all.get(id) ?? []) : [];
  const chosenIds = new Set(chosen.map((i) => i.id));
  const inCart = new Set(hydrated ? lines.map(lineKey) : []);
  const isInCart = (i: BuildItem) => inCart.has(lineKey({ productId: i.id, variantId: i.variantId }));

  const total = chosen.reduce((n, i) => n + i.price, 0);
  const isFrom = chosen.some((i) => i.from);
  const ready = chosen.filter((i) => i.state === "cart");
  const toAdd = ready.filter((i) => !isInCart(i));

  function addAll() {
    const failed = toAdd.filter(
      (i) =>
        addToCart({
          id: i.id,
          slug: i.slug,
          name: i.name,
          sku: i.sku,
          price: i.price,
          compareAtPrice: i.compareAtPrice,
          stock: i.stock,
          image: i.image,
          variantId: i.variantId,
          variantTitle: i.variantTitle,
          toOrder: i.toOrder,
        }) === 0,
    );
    if (failed.length) toast.error("Some parts are out of stock", { description: failed.map((i) => i.name).join(", ") });
    if (failed.length < toAdd.length) openCart();
  }

  const totalText = `${isFrom ? "From " : ""}${formatINR(total)}`;
  const message = [
    `Hi Onespot, I'm planning a build for my ${bikeLabel}:`,
    ...chosen.slice(0, 20).map((i) => `- ${i.name} (${i.sku})`),
    chosen.length > 20 ? `- and ${chosen.length - 20} more` : null,
    "Can you confirm fitment, availability and fitting?",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1fr)_23rem] xl:gap-x-16">
      <div className="min-w-0">
        <h2 className="display type-h2">Choose the parts</h2>
        <p className="type-body mt-4 max-w-2xl text-text-muted">
          Every part here is listed for your {bikeLabel}. A listing is not a confirmed fitment unless it says so, so check with us before you order.
        </p>
        {groups.length > 1 && (
          <nav aria-label="Part categories" className="mt-6">
            <ul className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {groups.map((g) => (
                <li key={g.slug}>
                  <a href={`#build-${g.slug}`} className={chipClass()}>
                    {g.name} <span className="text-[0.8125rem] tabular-nums text-text-muted">{g.items.length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="mt-10 space-y-12">
          {groups.map((g) => (
            <Group key={g.slug} group={g} chosen={chosenIds} isInCart={isInCart} onToggle={(id) => toggle(bikeId, id)} />
          ))}
        </div>
      </div>

      <aside aria-labelledby="build-summary-title" id="build-summary" className="scroll-mt-24 self-start rounded-panel border border-line bg-surface shadow-card lg:sticky lg:top-24">
        <div className="border-b border-line p-5 sm:p-6">
          <h2 id="build-summary-title" className="type-h3">
            Your build
          </h2>
          <p className="type-small mt-1 text-text-muted">{bikeLabel}</p>
        </div>
        {chosen.length === 0 ? (
          <p className="p-5 text-[0.9375rem] leading-relaxed text-text-muted sm:p-6">Add parts from the list and they appear here with an estimated total. Your build is saved on this device.</p>
        ) : (
          <ul className="divide-y divide-line overflow-y-auto px-5 sm:px-6 lg:max-h-[max(12rem,calc(100dvh-33rem))]" tabIndex={0} aria-label="Parts in your build">
            {chosen.map((i) => (
              <li key={i.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] leading-snug">{i.name}</p>
                  <p className="mt-1 text-sm tabular-nums text-text-muted">{priceText(i)}</p>
                  {i.state === "cart" ? (
                    isInCart(i) && <p className="mt-1 text-[0.8125rem] text-success">In your cart</p>
                  ) : (
                    <Link href={`/products/${i.slug}`} className="mt-0.5 inline-flex min-h-8 items-center text-[0.8125rem] underline underline-offset-4 hover:text-brand">
                      {PAGE_ACTION[i.state]}
                      <span className="sr-only">: {i.name}</span>
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => toggle(bikeId, i.id)}
                  aria-label={`Remove ${i.name} from the build`}
                  className="-mr-3 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:text-white"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-line p-5 sm:p-6">
          <div role="status" className="flex items-baseline justify-between gap-4">
            <span className="text-[0.9375rem]">
              Estimated total
              <span className="block text-[0.8125rem] tabular-nums text-text-muted">
                {chosen.length} {chosen.length === 1 ? "part" : "parts"}
              </span>
            </span>
            <span className="font-heading text-2xl font-semibold tabular-nums tracking-tight">{totalText}</span>
          </div>
          <p className="mt-3 text-[0.8125rem] leading-5 text-text-muted">An estimate from today&apos;s prices. Shipping and fitting are not included.</p>
          <div className="mt-5 grid gap-3">
            {ready.length > 0 && toAdd.length === 0 ? (
              <Button type="button" variant="brand" size="lg" onClick={openCart}>
                <ShoppingBag data-icon="inline-start" /> View cart
              </Button>
            ) : (
              <Button type="button" variant="brand" size="lg" disabled={toAdd.length === 0} onClick={addAll}>
                <ShoppingBag data-icon="inline-start" />
                {toAdd.length === 0 ? "Add to cart" : `Add ${toAdd.length} ${toAdd.length === 1 ? "part" : "parts"} to cart`}
              </Button>
            )}
            {chosen.length > 0 && <WhatsAppButton whatsappNumber={whatsappNumber} message={message} label="Ask about this build" variant="surface" />}
          </div>
          {chosen.length > ready.length && (
            <p className="mt-3 text-[0.8125rem] leading-5 text-text-muted">
              {chosen.length - ready.length} of your parts cannot be added from here. Open their pages above, or ask us.
            </p>
          )}
          {chosen.length > 0 && (
            <button type="button" onClick={() => clear(bikeId)} className="mt-2 inline-flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-white">
              Clear build
            </button>
          )}
        </div>
      </aside>

      {chosen.length > 0 && (
        <div className="sticky bottom-0 z-30 -mx-5 -mt-14 flex items-center justify-between gap-4 border-t border-line bg-ink-2 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:mx-0 sm:rounded-t-lg sm:border-x lg:hidden">
          <p className="text-sm text-text-muted">
            {chosen.length} {chosen.length === 1 ? "part" : "parts"}, estimate
            <span className="block font-heading text-lg font-semibold tabular-nums text-white">{totalText}</span>
          </p>
          <Button asChild variant="surface" size="lg">
            <a href="#build-summary">View build</a>
          </Button>
        </div>
      )}
    </div>
  );
}

function Group({ group: g, chosen, isInCart, onToggle }: { group: BuildGroup; chosen: Set<string>; isInCart: (i: BuildItem) => boolean; onToggle: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const long = g.items.length > PREVIEW + 2;
  const items = long && !open ? g.items.slice(0, PREVIEW) : g.items;
  const picked = g.items.filter((i) => chosen.has(i.id)).length;
  return (
    <section id={`build-${g.slug}`} aria-labelledby={`build-${g.slug}-title`} className="scroll-mt-28">
      <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
        <h3 id={`build-${g.slug}-title`} className="type-h3">
          {g.name}
        </h3>
        <p className="shrink-0 text-sm tabular-nums text-text-muted">{picked > 0 ? `${picked} of ${g.items.length} chosen` : `${g.items.length} listed`}</p>
      </div>
      <ul className="mt-5 grid gap-3 md:grid-cols-2">
        {items.map((i) => (
          <li key={i.id}>
            <Item item={i} chosen={chosen.has(i.id)} inCart={isInCart(i)} onToggle={() => onToggle(i.id)} />
          </li>
        ))}
      </ul>
      {long && (
        <Button type="button" variant="surface" size="lg" className="mt-4 w-full sm:w-auto" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show fewer" : `Show all ${g.items.length}`}
          <span className="sr-only"> in {g.name}</span>
        </Button>
      )}
    </section>
  );
}

function Item({ item: i, chosen, inCart, onToggle }: { item: BuildItem; chosen: boolean; inCart: boolean; onToggle: () => void }) {
  return (
    <article className={cn("flex h-full gap-4 rounded-card border bg-surface p-3 transition-colors sm:p-4", chosen ? "border-brand" : "border-line")}>
      <div className={cn("relative isolate size-24 shrink-0 overflow-hidden rounded-lg", i.image ? "bg-(--plinth)" : "bg-ink-2")}>
        {i.image ? (
          <Image src={imageUrl(i.image, 300)} alt="" fill sizes="96px" className="object-contain p-1 mix-blend-multiply" />
        ) : (
          <ImagePlaceholder compact />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h4 className="text-[0.9375rem] font-medium leading-snug">
          <Link href={`/products/${i.slug}`} title={i.name} className="line-clamp-3 rounded-sm transition-colors hover:text-brand">
            {i.name}
          </Link>
        </h4>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="font-heading font-semibold tabular-nums">{priceText(i)}</span>
          <span className={cn("text-[0.8125rem]", i.state === "out" ? "text-danger" : i.state === "cart" ? "text-success" : "text-text-muted")}>{statusText(i)}</span>
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[0.8125rem] leading-5 text-text-muted">
          {i.madeFor ? (
            `Made for ${i.madeFor} only. Check it is your exact motorcycle.`
          ) : i.verified ? (
            <>
              <BadgeCheck className="size-4 shrink-0 text-success" aria-hidden="true" /> Verified fitment
            </>
          ) : (
            "Fitment not verified yet"
          )}
        </p>
        {i.electrical && <p className="text-[0.8125rem] leading-5 text-text-muted">Electrical part: professional fitting recommended</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3">
          <button
            type="button"
            aria-pressed={chosen}
            onClick={onToggle}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 font-heading text-sm font-medium transition-colors",
              chosen ? "border-brand bg-brand-soft" : "border-line-strong hover:border-white",
            )}
          >
            {chosen ? <Check className="size-4 text-brand" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
            {chosen ? "In your build" : "Add to build"}
            <span className="sr-only">: {i.name}</span>
          </button>
          {inCart && <span className="text-[0.8125rem] text-success">In your cart</span>}
        </div>
      </div>
    </article>
  );
}
