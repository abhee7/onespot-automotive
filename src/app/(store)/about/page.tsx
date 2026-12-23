import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ImageReveal } from "@/components/motion/image-reveal";
import { RevealGroup, RevealItem } from "@/components/motion/reveal-group";
import { MediaFrame } from "@/components/shared/media-frame";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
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

const MESSAGE = "Onespot Automotive is built around a passion for motorcycles, performance and customisation.";

/** Four pillars on a four-column grid: one large, one wide, two small. */
const PILLAR_SPAN = ["sm:col-span-2 lg:row-span-2", "sm:col-span-2", "", ""];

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
      <section
        aria-labelledby="about-hero-title"
        className="relative isolate flex min-h-[calc(100svh-6rem)] items-end overflow-hidden bg-ink lg:max-h-[60rem]"
      >
        <Image
          src={imageUrl(C.hero.image.src, 2400)}
          alt={C.hero.image.alt}
          fill
          preload
          sizes="100vw"
          className="-z-20 animate-settle object-cover object-[78%_center] sm:object-center"
        />
        <div aria-hidden="true" className="scrim-page absolute inset-x-0 bottom-0 -z-10 h-3/4 sm:hidden" />
        <div aria-hidden="true" className="scrim-left absolute inset-0 -z-10 hidden sm:block" />
        <div aria-hidden="true" className="scrim-bottom absolute inset-x-0 bottom-0 -z-10 hidden h-1/2 sm:block" />
        <div className="container-x pb-12 pt-40 sm:pb-20">
          <p className="eyebrow mb-5 animate-rise">{C.hero.eyebrow}</p>
          <h1 id="about-hero-title" className="display type-hero max-w-5xl animate-rise [animation-delay:80ms]">
            {C.hero.headingLines.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </h1>
          <div className="animate-rise [animation-delay:160ms]">
            <p className="type-lead mt-6 max-w-xl text-white/85">{C.hero.text}</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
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
      </section>

      <Section id="story" aria-labelledby="story-title" className="scroll-mt-16 md:scroll-mt-20">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-end lg:gap-x-16">
          <RevealGroup className="lg:col-span-7">
            <RevealItem>
              <h2
                id="story-title"
                className="text-balance font-heading text-[clamp(1.75rem,1.1rem+2.7vw,3.5rem)] font-medium leading-[1.12] tracking-[-0.03em]"
              >
                {MESSAGE}
              </h2>
            </RevealItem>
            <RevealItem index={1} className="type-lead mt-8 max-w-xl space-y-5 text-text-muted lg:mt-12">
              {C.philosophy.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </RevealItem>
          </RevealGroup>
          <figure className="lg:col-span-5">
            <ImageReveal className="aspect-[4/3] rounded-card lg:aspect-[4/5]">
              <MediaFrame
                src={C.story.image.src}
                alt={C.story.image.alt}
                ratio="fill"
                sizes="(min-width: 1024px) 40vw, 100vw"
              />
            </ImageReveal>
            {f.galleryIsIllustrative && (
              <figcaption className="type-label mt-3 text-text-muted">
                Illustrative photo. Pictures of our own workshop are on the way.
              </figcaption>
            )}
          </figure>
        </div>
      </Section>

      {/* shown once the founder's real name is set in src/content/about.ts; nothing is attributed to anyone before that */}
      {f.name && (
        <Section aria-labelledby="founder-title" divided width="narrow">
          <h2 id="founder-title" className="type-h3">
            {f.eyebrow}
          </h2>
          <figure className="mt-8">
            <blockquote className="font-heading text-[clamp(1.5rem,1.1rem+1.6vw,2.5rem)] font-medium leading-snug tracking-[-0.02em]">
              “{f.message}”
            </blockquote>
            <figcaption className="mt-8 flex items-center gap-4">
              {f.photo && (
                <span className="relative size-16 shrink-0 overflow-hidden rounded-full border border-line">
                  <Image src={imageUrl(f.photo.src, 200)} alt={f.photo.alt} fill sizes="64px" className="object-cover" />
                </span>
              )}
              <span>
                <span className="type-h4 block">{f.name}</span>
                <span className="type-label block text-text-muted">{f.role}</span>
              </span>
            </figcaption>
          </figure>
          {f.story.length > 0 && (
            <div className="type-body mt-10 max-w-[65ch] space-y-4 text-text-muted">
              {f.story.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          )}
        </Section>
      )}

      <Section aria-labelledby="philosophy-title" tone="ink-2">
        <SectionHeading id="philosophy-title" title={C.philosophy.heading} />
        <ul className="mt-10 grid gap-3 sm:mt-14 sm:grid-cols-2 sm:gap-4 lg:h-[44rem] lg:grid-cols-4 lg:grid-rows-2">
          {C.philosophy.pillars.map((pillar, i) => (
            <li key={pillar.title} className={PILLAR_SPAN[i]}>
              <article className="group relative h-full">
                <ImageReveal className={cn("rounded-card lg:aspect-auto lg:h-full", i < 2 ? "aspect-[4/3] sm:aspect-[16/9]" : "aspect-[4/3]")}>
                  <MediaFrame
                    src={pillar.image.src}
                    alt={pillar.image.alt}
                    ratio="fill"
                    scrim="bottom"
                    zoom
                    maxWidth={i === 0 ? 1600 : 1000}
                    sizes={i < 2 ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"}
                  />
                </ImageReveal>
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
                  <h3 className={i === 0 ? "display type-h2" : "type-h3"}>{pillar.title}</h3>
                  <p className={cn("mt-2 max-w-sm text-white/85", i === 0 ? "type-body" : "type-small")}>{pillar.body}</p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </Section>

      <section aria-labelledby="vision-title" className="relative isolate overflow-hidden bg-ink">
        <Image src={imageUrl(C.vision.image.src, 2000)} alt={C.vision.image.alt} fill sizes="100vw" className="-z-20 object-cover" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-ink/45" />
        <div aria-hidden="true" className="scrim-bottom absolute inset-0 -z-10" />
        <div className="container-x pb-14 pt-56 sm:pb-20 sm:pt-72 lg:pt-96">
          <RevealGroup className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-20">
            <RevealItem>
              <h2 id="vision-title" className="display type-h2">
                {C.vision.headingLines.join(" ")}
              </h2>
            </RevealItem>
            <RevealItem index={1} className="type-body max-w-xl space-y-4 text-white/85">
              {C.vision.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </RevealItem>
          </RevealGroup>
        </div>
      </section>

      <Section aria-labelledby="offer-title">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.5fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading id="offer-title" title={C.offer.heading} />
          </div>
          <ul className="border-t border-line">
            {offers.map((o) => (
              <li key={o.title} className="border-b border-line">
                <Link
                  href={o.href}
                  className="group flex items-center gap-5 rounded-lg py-4 transition-colors hover:text-brand sm:gap-8 sm:py-5"
                >
                  <MediaFrame
                    src={o.imageSrc}
                    alt=""
                    zoom
                    maxWidth={480}
                    sizes="(min-width: 640px) 160px, 96px"
                    className="w-24 shrink-0 sm:w-40"
                  />
                  <span className="type-h3 min-w-0 flex-1 text-balance">{o.title}</span>
                  <ArrowRight
                    className="size-5 shrink-0 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section aria-labelledby="about-cta-title" tone="ink-2" space="none" width={false} className="lg:grid lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col justify-center px-5 py-16 sm:px-8 sm:py-24 lg:py-32 lg:pl-[max(3rem,calc((100vw-1440px)/2+3rem))] lg:pr-16">
          <RevealGroup>
            <RevealItem>
              <h2 id="about-cta-title" className="display type-h1">
                {C.cta.heading}
              </h2>
            </RevealItem>
            <RevealItem index={1}>
              <p className="type-lead mt-6 max-w-md text-text-muted">{C.cta.text}</p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="brand" size="xl">
                  <Link href={C.cta.primaryCta.href}>
                    {C.cta.primaryCta.label} <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
                <Button asChild variant="outline-light" size="xl">
                  <Link href={C.cta.secondaryCta.href}>{C.cta.secondaryCta.label}</Link>
                </Button>
              </div>
            </RevealItem>
          </RevealGroup>
        </div>
        <ImageReveal className="aspect-[4/3] lg:aspect-auto lg:min-h-[40rem]">
          <MediaFrame src={C.cta.image.src} alt={C.cta.image.alt} ratio="fill" sizes="(min-width: 1024px) 45vw, 100vw" />
        </ImageReveal>
      </Section>
    </>
  );
}
