import { Reveal } from "@/components/shared/reveal";
import type { BrandDTO } from "@/types";

export function BrandsStrip({ brands }: { brands: BrandDTO[] }) {
  if (brands.length === 0) return null;
  return (
    <section aria-label="Brands" className="border-y border-line bg-surface/40 py-16 sm:py-20">
      <div className="container-x">
        <Reveal>
          <p className="eyebrow">Brands</p>
          <ul className="mt-8 flex flex-wrap items-center gap-x-10 gap-y-6 sm:gap-x-14">
            {brands.map((b, i) => (
              <li
                key={b.id}
                className={
                  "font-heading text-2xl font-bold uppercase text-white/35 transition-colors duration-300 hover:text-white sm:text-4xl " +
                  (i % 3 === 1 ? "tracking-[0.18em] font-medium" : i % 3 === 2 ? "italic tracking-tight" : "tracking-[-0.04em]")
                }
              >
                {b.name}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs text-text-muted">
            Sample brands shown for demonstration — not verified partnerships.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
