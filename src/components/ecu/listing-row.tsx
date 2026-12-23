import Image from "next/image";
import Link from "next/link";
import { Cpu } from "lucide-react";
import { formatINR, imageUrl } from "@/lib/format";
import { MRP_LABEL, PRICE_ON_REQUEST } from "@/lib/powertronic/constants";
import type { ImageDTO } from "@/types";

type ListingRowProps = {
  image: ImageDTO | null;
  name: string;
  /** Product page; null when the listing has none. */
  href: string | null;
  /** Status and product badges. */
  badges: React.ReactNode;
  facts: { label: string; value: string }[];
  price: number | null;
  mrp?: number | null;
  /** Buttons, right-hand side on desktop. */
  children: React.ReactNode;
};

/**
 * One motorcycle-specific ECU or FuelX listing as a row of a spec table; it stacks into a card on phones. Without a
 * photo it shows a chip symbol, never a photo of another unit.
 */
export function ListingRow({ image, name, href, badges, facts, price, mrp, children }: ListingRowProps) {
  return (
    <article className="grid gap-x-5 gap-y-5 p-4 transition-colors hover:bg-surface-2/40 sm:p-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)_minmax(0,0.9fr)_11.5rem] lg:items-center lg:gap-x-8">
      <div className="flex min-w-0 items-start gap-4 sm:gap-5">
        {image ? (
          <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-(--plinth) sm:size-24">
            <Image src={imageUrl(image.url, 400)} alt={image.alt || name} fill sizes="96px" className="object-contain p-1 mix-blend-multiply" />
          </div>
        ) : (
          <div aria-hidden="true" className="flex size-20 shrink-0 items-center justify-center rounded-lg border border-line bg-ink-2 text-line-strong sm:size-24">
            <Cpu className="size-8" strokeWidth={1.25} />
          </div>
        )}
        <div className="min-w-0">
          <h3 className="type-h4 break-words">
            {href ? (
              <Link href={href} className="rounded-sm transition-colors hover:text-brand">
                {name}
              </Link>
            ) : (
              name
            )}
          </h3>
          <div className="mt-2.5 flex flex-wrap gap-2">{badges}</div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-5 gap-y-3 lg:grid-cols-1">
        {facts.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="type-label text-text-muted">{f.label}</dt>
            <dd className="mt-0.5 break-words text-[0.9375rem] tabular-nums">{f.value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <p className="type-label text-text-muted">Onespot price</p>
        <p className="mt-0.5 font-heading text-lg font-semibold tabular-nums">{price ? formatINR(price) : PRICE_ON_REQUEST}</p>
        {mrp ? (
          <p className="mt-1 text-[0.8125rem] leading-5 text-text-muted">
            {MRP_LABEL} <span className="whitespace-nowrap tabular-nums text-white">{formatINR(mrp)}</span>
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2.5 sm:max-w-md lg:max-w-none lg:grid-cols-1">{children}</div>
    </article>
  );
}

/** The bordered table around listing rows. */
export function ListingRows({ children, className }: { children: React.ReactNode; className?: string }) {
  return <ul className={`card-surface divide-y divide-line overflow-hidden ${className ?? ""}`}>{children}</ul>;
}
