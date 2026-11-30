import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { imageUrl } from "@/lib/format";

const HERO = "https://images.unsplash.com/photo-1552306062-29a5560e1c31";

type HeroProps = { categoryCount: number; productCount: number; city: string; state: string };

type Stat = { value: string; label: string };

export function Hero({ categoryCount, productCount, city, state }: HeroProps) {
  // every figure is live data (or a plain statement of service); the product stat hides itself at 0
  const stats: Stat[] = [
    ...(categoryCount > 0 ? [{ value: String(categoryCount), label: "Categories" }] : []),
    ...(productCount > 0 ? [{ value: String(productCount), label: "Products" }] : []),
    { value: "On request", label: "Installation" },
  ];
  return (
    <section aria-labelledby="hero-title" className="relative isolate flex min-h-[100svh] items-end overflow-hidden bg-ink">
      <Image
        src={imageUrl(HERO, 2400)}
        alt="A rider on a motorcycle at night in a mountain valley, lit by warm headlights"
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover object-[60%_center]"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/10 to-ink/40" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/70 via-transparent to-transparent" />

      {/* Above-the-fold entrance uses CSS (tw-animate-css) so the headline never waits on JS. */}
      <div className="container-x pb-12 pt-40 sm:pb-16 lg:pb-20">
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-700" style={{ animationFillMode: "both" }}>
          <p className="mb-6 inline-flex items-center gap-2 font-heading text-[11px] font-medium uppercase tracking-[0.24em] text-white/80">
            <MapPin className="size-3.5 text-brand" aria-hidden="true" />
            {city} · {state}
          </p>
        </div>
        <div
          className="animate-in fade-in slide-in-from-bottom-6 duration-700"
          style={{ animationDelay: "80ms", animationFillMode: "both" }}
        >
          <h1 id="hero-title" className="display max-w-5xl text-[clamp(3.25rem,11vw,9.5rem)] [text-shadow:0_2px_30px_rgb(0_0_0/0.35)]">
            Upgrade
            <br />
            your ride<span className="text-brand">.</span>
          </h1>
        </div>
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700" style={{ animationDelay: "180ms", animationFillMode: "both" }}>
          <p className="mt-8 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
            Premium accessories. Precision modifications. Built for riders who stand apart.
          </p>
        </div>
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700" style={{ animationDelay: "260ms", animationFillMode: "both" }}>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brand" size="xl">
              <Link href="/shop">
                Explore collection <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild variant="outline-light" size="xl">
              <Link href="/modifications">Discover modifications</Link>
            </Button>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-8 border-t border-white/15 pt-6 sm:flex-row sm:items-end sm:justify-between">
          <dl className="flex gap-8 sm:gap-12">
            {stats.map((s) => (
              <div key={s.label}>
                <dd className="font-heading text-xl font-bold tracking-tight sm:text-3xl">{s.value}</dd>
                <dt className="mt-1 font-heading text-[10px] font-medium uppercase tracking-[0.2em] text-text-muted sm:text-[11px]">
                  {s.label}
                </dt>
              </div>
            ))}
          </dl>
          <a
            href="#categories"
            className="hidden items-center gap-3 font-heading text-[11px] font-medium uppercase tracking-[0.24em] text-white/70 transition-colors hover:text-white sm:inline-flex"
          >
            Scroll
            <ChevronDown className="size-4 motion-safe:animate-bounce" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
