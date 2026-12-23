import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { imageUrl } from "@/lib/format";

const HERO = "https://images.unsplash.com/photo-1552306062-29a5560e1c31";

type HeroProps = { productCount: number; city: string; state: string };

/**
 * Homepage hero. The rider stands near the middle of the photo, so on larger screens the photo is moved right, out from
 * under the headline; on phones it is moved up and cropped to the bike, and fades into the text below. The entrance is CSS
 * only (animate-rise), so the headline never waits for JavaScript. With the announcement bar showing, the hero is that much
 * shorter (two lines of text on a phone, one from sm), so its last line stays on the first screen.
 */
export function Hero({ productCount, city, state }: HeroProps) {
  const place = [city, state].filter(Boolean).join(", ");
  return (
    <section aria-labelledby="hero-title" className="relative isolate flex min-h-svh items-end overflow-hidden bg-ink [body:has([data-announcement])_&]:min-h-[calc(100svh-3.0625rem)] sm:[body:has([data-announcement])_&]:min-h-[calc(100svh-2.3125rem)]">
      <div className="absolute inset-x-0 -top-[24svh] -z-10 h-[67svh] overflow-hidden md:left-[22%] md:right-auto md:top-0 md:h-full md:w-full">
        <Image
          src={imageUrl(HERO, 2400)}
          alt="A rider on a motorcycle at night in a mountain valley, its headlight shining under a starry sky"
          fill
          preload
          sizes="(max-width: 767px) 220vw, 100vw"
          className="animate-settle object-cover object-[42%_center] md:object-center"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink from-5% via-transparent via-40% to-ink/20 md:from-1% md:via-25%" />
      </div>
      {/* outside the clipped box and 2px wider, so the photo never shows a hairline edge */}
      <div aria-hidden="true" className="absolute inset-y-0 left-[calc(22%-2px)] -z-10 hidden w-2/5 bg-gradient-to-r from-ink from-3% to-transparent md:block" />

      <div className="container-x pb-6 pt-[31svh] sm:pb-12 md:pt-32 lg:pb-14">
        <h1
          id="hero-title"
          className="display max-w-[6.7em] text-[clamp(2.75rem,min(1.3rem+6.4vw,12svh),7.5rem)] leading-[0.95] [text-shadow:0_2px_24px_rgb(0_0_0/0.45)]"
        >
          <span className="block animate-rise">Built for riders.</span>{" "}
          <span className="block animate-rise [animation-delay:90ms]">Made for the road.</span>
        </h1>
        <p className="type-lead mt-6 max-w-[34rem] animate-rise text-white/85 [animation-delay:180ms]">
          Discover premium motorcycle accessories, performance upgrades and modifications designed for riders who demand more.
        </p>
        <div className="mt-7 flex animate-rise flex-col gap-3 [animation-delay:260ms] sm:flex-row">
          <Button asChild variant="brand" size="xl">
            <Link href="/shop">
              Explore collection <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
          <Button asChild variant="outline-light" size="xl">
            <Link href="/shop-by-bike">Shop by bike</Link>
          </Button>
        </div>
        {/* live figures only: the count hides itself when nothing is published */}
        <p className="type-small mt-6 flex animate-rise flex-wrap gap-x-6 text-white/75 [animation-delay:340ms] md:justify-end">
          {productCount > 0 && <span className="tabular-nums">{productCount} products in the shop</span>}
          {place && <span>Workshop in {place}</span>}
        </p>
      </div>
    </section>
  );
}
