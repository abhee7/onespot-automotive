import Image from "next/image";
import Link from "next/link";
import type { BrandDTO } from "@/types";

type Props = {
  brands: BrandDTO[];
  /** Show the brand name under each logo (used on /brands). */
  showNames?: boolean;
  /** Mark the first N images as high priority. */
  priorityCount?: number;
};

/**
 * Responsive logo wall on a white surface: 2 / 4 / 6 per row (mobile / tablet / desktop).
 * Logos keep their original artwork and aspect ratio (object-contain inside fixed tiles).
 */
export function BrandLogoGrid({ brands, showNames = false, priorityCount = 0 }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
      {brands.map((b, i) =>
        b.logoUrl ? (
          <li key={b.id}>
            <Link
              href={`/brands/${b.slug}`}
              className="group block rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-brand"
              aria-label={`${b.name} — view products`}
            >
              <span className="relative flex aspect-[3/2] items-center justify-center rounded-md bg-white transition-[background-color,box-shadow] duration-300 group-hover:bg-neutral-50 group-hover:shadow-[0_6px_24px_-12px_rgb(0_0_0/0.25)]">
                <span className="relative h-[58%] w-[72%]">
                  <Image
                    src={b.logoUrl}
                    alt={`${b.name} logo`}
                    fill
                    sizes="(min-width: 1024px) 180px, (min-width: 768px) 22vw, 42vw"
                    className="object-contain transition-transform duration-300 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    priority={i < priorityCount}
                  />
                </span>
              </span>
              {showNames ? (
                <span className="mt-2 block text-center font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500 transition-colors group-hover:text-neutral-900">
                  {b.name}
                </span>
              ) : null}
            </Link>
          </li>
        ) : null,
      )}
    </ul>
  );
}
