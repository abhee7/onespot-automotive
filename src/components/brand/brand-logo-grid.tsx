import Image from "next/image";
import Link from "next/link";
import type { BrandDTO } from "@/types";

type Props = {
  brands: BrandDTO[];
  /** Show the brand name under each logo (used on /brands, on a dark background). */
  showNames?: boolean;
  /** Preload the first N logos (above the fold only). */
  priorityCount?: number;
};

/**
 * Responsive logo wall: 2 / 4 / 6 per row (mobile / tablet / desktop). Each logo sits on its own white plate, so the
 * original artwork stays legible on a dark or a light section.
 */
export function BrandLogoGrid({ brands, showNames = false, priorityCount = 0 }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-6">
      {brands.map((b, i) =>
        b.logoUrl ? (
          <li key={b.id}>
            <Link
              href={`/brands/${b.slug}`}
              className="group block rounded-card outline-offset-4 focus-visible:outline-2 focus-visible:outline-brand"
              aria-label={`${b.name}: view brand`}
            >
              <span className="relative flex aspect-[3/2] items-center justify-center rounded-card bg-white ring-1 ring-black/5 transition-shadow duration-300 group-hover:shadow-lift">
                <span className="relative h-[56%] w-[72%]">
                  <Image
                    src={b.logoUrl}
                    alt={`${b.name} logo`}
                    fill
                    sizes="(min-width: 1024px) 180px, (min-width: 768px) 22vw, 42vw"
                    className="object-contain transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]"
                    preload={i < priorityCount}
                  />
                </span>
              </span>
              {showNames ? (
                <span className="mt-3 block text-center text-sm font-medium text-text-muted transition-colors group-hover:text-white">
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
