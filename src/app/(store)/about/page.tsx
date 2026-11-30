import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { ImageReveal } from "@/components/about/image-reveal";
import { Reveal } from "@/components/shared/reveal";
import { Button } from "@/components/ui/button";
import { ABOUT_CONTENT as C } from "@/content/about";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCategories } from "@/services/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: C.seo.title,
  description: C.seo.description,
  alternates: { canonical: "/about" },
  openGraph: {
    title: `${C.seo.title} | Onespot Automotive`,
    description: C.seo.description,
    images: [{ url: imageUrl(C.hero.image.src, 1200), alt: C.hero.image.alt }],
  },
};

/** Renders a trailing full stop in the brand colour — the site's display-heading signature. */
function Stop({ text }: { text: string }) {
  if (!text.endsWith(".")) return <>{text}</>;
  return (
    <>
      {text.slice(0, -1)}
      <span className="text-brand">.</span>
    </>
  );
}

function AccentRule({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block h-[3px] w-16 bg-brand", className)} />;
}

const pad = (n: number) => String(n).padStart(2, "0");

export default async function AboutPage() {
  const categories = await getCategories();
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  // Cards tied to a category only appear while that category exists and is active; they use its admin-managed photo.
  const offers = C.offer.items.flatMap((item) => {
    if (!item.categorySlug) return [{ ...item, imageSrc: item.image.src }];
    const cat = bySlug.get(item.categorySlug);
    return cat ? [{ ...item, href: `/categories/${cat.slug}`, imageSrc: cat.imageUrl ?? item.image.src }] : [];
  });
  const f = C.founder;

  return (
    <>
      {/* 1 — HERO */}
      <section aria-labelledby="about-hero-title" className="relative isolate flex min-h-[92svh] items-end overflow-hidden bg-ink">
        <Image
          src={imageUrl(C.hero.image.src, 2400)}
          alt={C.hero.image.alt}
          fill
          priority
          sizes="100vw"
          className="-z-20 object-cover object-center motion-safe:animate-in motion-safe:zoom-in-110 motion-safe:duration-[2400ms] motion-safe:ease-out"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/35 to-ink/55" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/75 via-ink/20 to-transparent" />

        <div className="container-x pb-14 pt-40 sm:pb-20 lg:pb-24">
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-700" style={{ animationFillMode: "both" }}>
            <p className="eyebrow mb-6">{C.hero.eyebrow}</p>
          </div>
          <h1
            id="about-hero-title"
            className="display max-w-6xl text-[clamp(2.75rem,8.5vw,8rem)] [text-shadow:0_2px_30px_rgb(0_0_0/0.35)]"
          >
            {C.hero.headingLines.map((line, i) => (
              <span
                key={line}
                className={cn("block animate-in fade-in slide-in-from-bottom-6 duration-700", i > 0 && "text-brand")}
                style={{ animationDelay: `${100 + i * 120}ms`, animationFillMode: "both" }}
              >
                {line}
              </span>
            ))}
          </h1>
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700" style={{ animationDelay: "360ms", animationFillMode: "both" }}>
            <p className="mt-8 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">{C.hero.text}</p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="brand" size="xl">
                <Link href={C.hero.primaryCta.href}>
                  {C.hero.primaryCta.label} <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="outline-light" size="xl">
                <Link href={C.hero.secondaryCta.href}>{C.hero.secondaryCta.label}</Link>
              </Button>
            </div>
          </div>
        </div>
        <a
          href="#story"
          className="absolute bottom-8 right-5 hidden items-center gap-3 font-heading text-[11px] font-medium uppercase tracking-[0.24em] text-white/70 transition-colors hover:text-white sm:right-8 sm:inline-flex lg:right-12"
        >
          Scroll
          <ChevronDown className="size-4 motion-safe:animate-bounce" aria-hidden="true" />
        </a>
      </section>

      {/* 2 — OUR STORY */}
      <section id="story" aria-labelledby="story-title" className="scroll-mt-20 py-24 sm:py-32">
        <div className="container-x grid items-center gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-24">
          <Reveal>
            <p className="eyebrow mb-6">{C.story.eyebrow}</p>
            <h2 id="story-title" className="display text-[clamp(2.5rem,5.5vw,5rem)]">
              <Stop text={C.story.heading} />
            </h2>
            <AccentRule className="mt-8" />
            <div className="mt-8 max-w-xl space-y-5 text-base leading-relaxed text-text-muted sm:text-lg">
              {C.story.paragraphs.map((p, i) => (
                <p key={i} className={cn(i === 0 && "text-text")}>
                  {p}
                </p>
              ))}
            </div>
          </Reveal>
          <ImageReveal className="aspect-[4/5] rounded-sm bg-surface lg:aspect-[5/6]" from="right">
            <Image
              src={imageUrl(C.story.image.src, 1400)}
              alt={C.story.image.alt}
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </ImageReveal>
        </div>
      </section>

      {/* 3 — THE FOUNDER'S PASSION */}
      <section aria-labelledby="founder-title" className="border-t border-line bg-surface/40 py-24 sm:py-32">
        <div className="container-x">
          <Reveal>
            <p className="eyebrow mb-6">{f.eyebrow}</p>
            <h2 id="founder-title" className="display max-w-5xl text-[clamp(2.5rem,5.5vw,5rem)]">
              <Stop text={f.heading} />
            </h2>
          </Reveal>

          <div className="mt-16 grid gap-14 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
            <Reveal delay={0.05} className="flex flex-col gap-10 lg:sticky lg:top-28 lg:self-start">
              <figure>
                <AccentRule />
                <blockquote className="mt-8 font-heading text-2xl font-semibold leading-snug tracking-tight sm:text-3xl lg:text-[2.1rem]">
                  <span aria-hidden="true" className="mr-1 text-brand">
                    &ldquo;
                  </span>
                  {f.message}
                  <span aria-hidden="true" className="ml-1 text-brand">
                    &rdquo;
                  </span>
                </blockquote>
                <figcaption className="mt-8 flex items-center gap-4">
                  {f.photo && (
                    <span className="relative size-16 shrink-0 overflow-hidden rounded-full border border-line">
                      <Image src={imageUrl(f.photo.src, 200)} alt={f.photo.alt} fill sizes="64px" className="object-cover" />
                    </span>
                  )}
                  <span>
                    {f.name && <span className="block font-heading text-lg font-bold uppercase tracking-tight">{f.name}</span>}
                    <span className="block font-heading text-[11px] font-medium uppercase tracking-[0.22em] text-text-muted">{f.role}</span>
                  </span>
                </figcaption>
              </figure>
              {f.story.length > 0 && (
                <div className="space-y-4 border-l border-line pl-6 text-base leading-relaxed text-text-muted">
                  {f.story.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              )}
            </Reveal>

            <div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-6 sm:gap-4" aria-label="Motorcycle modification work">
                {f.gallery.map((img, i) => (
                  <li
                    key={img.src}
                    className={cn(
                      "col-span-1",
                      i === 0 && "col-span-2 sm:col-span-4 sm:row-span-2",
                      i === 1 && "sm:col-span-2",
                      i === 2 && "sm:col-span-2",
                      i === 3 && "sm:col-span-3",
                      i === 4 && "sm:col-span-3",
                    )}
                  >
                    <ImageReveal
                      delay={i * 0.08}
                      className={cn("group h-full rounded-sm bg-surface", i === 0 ? "aspect-[4/3] sm:aspect-auto" : "aspect-[4/3]")}
                    >
                      <Image
                        src={imageUrl(img.src, i === 0 ? 1200 : 700)}
                        alt={img.alt}
                        fill
                        sizes={i === 0 ? "(min-width: 1024px) 38vw, 100vw" : "(min-width: 1024px) 20vw, 50vw"}
                        className="object-cover grayscale-[35%] transition duration-700 ease-out group-hover:scale-[1.05] group-hover:grayscale-0"
                      />
                      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-transparent" />
                      <span className="absolute bottom-3 left-3 right-3 font-heading text-[10px] font-semibold uppercase tracking-[0.2em] text-white/90 sm:bottom-4 sm:left-4 sm:text-[11px]">
                        <span className="mr-2 text-brand">{pad(i + 1)}</span>
                        {img.caption}
                      </span>
                    </ImageReveal>
                  </li>
                ))}
              </ul>
              {f.galleryIsIllustrative && (
                <p className="mt-4 text-xs text-text-muted">Illustrative photography. Onespot&apos;s own workshop photos coming soon.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4 — OUR PHILOSOPHY */}
      <section aria-labelledby="philosophy-title" className="border-t border-line py-24 sm:py-32">
        <div className="container-x">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end lg:gap-20">
            <Reveal>
              <p className="eyebrow mb-6">{C.philosophy.eyebrow}</p>
              <h2 id="philosophy-title" className="display text-[clamp(2.5rem,5.5vw,5rem)]">
                <Stop text={C.philosophy.heading} />
              </h2>
            </Reveal>
            <Reveal delay={0.05} className="space-y-5 text-base leading-relaxed text-text-muted sm:text-lg">
              {C.philosophy.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </Reveal>
          </div>

          <ul className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {C.philosophy.pillars.map((pillar, i) => (
              <li key={pillar.title}>
                <Reveal delay={i * 0.07} className="h-full">
                  <article className="group relative flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-sm border border-line bg-surface">
                    <Image
                      src={imageUrl(pillar.image.src, 800)}
                      alt={pillar.image.alt}
                      fill
                      sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover opacity-85 transition duration-700 ease-out group-hover:scale-[1.06] group-hover:opacity-100"
                    />
                    <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-transparent" />
                    <div className="relative p-6 sm:p-7">
                      <p className="font-heading text-sm font-semibold tabular-nums text-brand">{pad(i + 1)}</p>
                      <span
                        aria-hidden="true"
                        className="mt-4 block h-[2px] w-8 bg-brand transition-all duration-500 ease-out group-hover:w-16"
                      />
                      <h3 className="mt-4 font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">{pillar.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/75">{pillar.body}</p>
                    </div>
                  </article>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 5 — WHAT WE OFFER */}
      <section aria-labelledby="offer-title" className="border-t border-line bg-surface/40 py-24 sm:py-32">
        <div className="container-x">
          <Reveal>
            <p className="eyebrow mb-6">{C.offer.eyebrow}</p>
            <h2 id="offer-title" className="display max-w-4xl text-[clamp(2.5rem,5.5vw,5rem)]">
              <Stop text={C.offer.heading} />
            </h2>
          </Reveal>
          <ul className="mt-14 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {offers.map((o, i) => (
              <li key={o.title}>
                <Reveal delay={(i % 3) * 0.06}>
                  <Link
                    href={o.href}
                    className="group relative flex aspect-[4/3] flex-col justify-between overflow-hidden rounded-sm border border-line bg-surface p-5 sm:p-6"
                  >
                    <Image
                      src={imageUrl(o.imageSrc, 900)}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover transition duration-700 ease-out group-hover:scale-[1.05]"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/40 to-ink/20 transition-colors duration-500 group-hover:from-ink/85"
                    />
                    <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-brand transition-transform duration-500 ease-out group-hover:scale-x-100" />
                    <span className="relative font-heading text-[11px] font-medium tracking-[0.2em] text-white/70">{pad(i + 1)}</span>
                    <span className="relative flex items-end justify-between gap-4">
                      <span className="font-heading text-xl font-bold uppercase leading-tight tracking-tight sm:text-2xl">{o.title}</span>
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-white/30 text-white transition-all duration-300 group-hover:border-brand group-hover:bg-brand group-hover:text-ink">
                        <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                      </span>
                    </span>
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 6 — OUR VISION */}
      <section aria-labelledby="vision-title" className="relative isolate overflow-hidden border-t border-line py-28 sm:py-40">
        <Image
          src={imageUrl(C.vision.image.src, 2000)}
          alt=""
          fill
          sizes="100vw"
          className="-z-20 object-cover opacity-30"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-ink via-ink/70 to-ink" />
        <div className="container-x">
          <Reveal>
            <p className="eyebrow mb-8">{C.vision.eyebrow}</p>
            <h2 id="vision-title" className="display max-w-6xl text-[clamp(2.25rem,5.5vw,5.25rem)]">
              <span className="block text-white/55">{C.vision.headingLines[0]}</span>
              <span className="mt-2 block">
                <Stop text={C.vision.headingLines[1]} />
              </span>
            </h2>
          </Reveal>
          <Reveal delay={0.08} className="mt-14 grid gap-8 border-t border-white/15 pt-10 md:grid-cols-2 md:gap-16">
            {C.vision.paragraphs.map((p, i) => (
              <p key={i} className={cn("text-base leading-relaxed sm:text-lg", i === 0 ? "text-text" : "text-text-muted")}>
                {p}
              </p>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 7 — FINAL CTA */}
      <section aria-labelledby="about-cta-title" className="relative isolate flex min-h-[80svh] items-center overflow-hidden bg-ink">
        <Image src={imageUrl(C.cta.image.src, 2400)} alt={C.cta.image.alt} fill sizes="100vw" className="-z-20 object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-ink/60" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-transparent to-ink/60" />
        <div className="container-x py-28 text-center">
          <Reveal>
            <AccentRule className="mx-auto" />
            <h2 id="about-cta-title" className="display mx-auto mt-10 max-w-5xl text-[clamp(2.75rem,7.5vw,7rem)]">
              <Stop text={C.cta.heading} />
            </h2>
            <p className="mx-auto mt-8 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">{C.cta.text}</p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild variant="brand" size="xl">
                <Link href={C.cta.primaryCta.href}>
                  {C.cta.primaryCta.label} <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="outline-light" size="xl">
                <Link href={C.cta.secondaryCta.href}>{C.cta.secondaryCta.label}</Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
