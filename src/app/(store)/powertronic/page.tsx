import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ExternalLink } from "lucide-react";
import { CompatibilitySelector } from "@/components/powertronic/compatibility-selector";
import { InstallationEnquiryForm } from "@/components/powertronic/installation-enquiry-form";
import { AccessoryMedia, HeroProductImage } from "@/components/powertronic/product-media";
import { collectionHref } from "@/components/powertronic/collection";
import { ENQUIRY_ID, SELECTOR_ID } from "@/components/powertronic/shared";
import { MapMesh, TechGrid } from "@/components/powertronic/tech-art";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { Reveal } from "@/components/shared/reveal";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { POWERTRONIC_CONTENT as C } from "@/content/powertronic";
import { POWERTRONIC } from "@/lib/powertronic/constants";
import { formatDate, formatINR } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { getPowertronicAccessories, getPowertronicCatalog, getPowertronicImages } from "@/services/powertronic";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: C.seo.title,
  description: C.seo.description,
  alternates: { canonical: POWERTRONIC.pagePath },
  openGraph: { title: `${C.seo.title} | Onespot Automotive`, description: C.seo.description, url: POWERTRONIC.pagePath },
};

const pad = (n: number) => String(n).padStart(2, "0");
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function SectionHead({ n, eyebrow, title, id, children }: { n: number; eyebrow: string; title: string; id: string; children?: React.ReactNode }) {
  return (
    <Reveal>
      <p className="eyebrow mb-6">
        <span className="tabular-nums">{pad(n)}</span> · {eyebrow}
      </p>
      <h2 id={id} className="display max-w-4xl text-[clamp(2.25rem,5vw,4.5rem)]">
        {title}
        <span className="text-brand">.</span>
      </h2>
      {children}
    </Reveal>
  );
}

function OfficialLinks({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {C.officialReference.links.map((l) => (
        <li key={l.url}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-sm border border-line px-3.5 font-heading text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors hover:border-brand hover:text-brand"
          >
            {l.label}
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function PendingPanel({ text }: { text: string }) {
  return (
    <div className="relative mt-10 overflow-hidden rounded-md border border-dashed border-line p-6 sm:p-8">
      <p className="max-w-xl text-base leading-relaxed text-text-muted">{text}</p>
      <OfficialLinks className="mt-6" />
    </div>
  );
}

export default async function PowertronicPage({ searchParams }: PageProps<"/powertronic">) {
  const [sp, catalog, accessories, settings, images] = await Promise.all([
    searchParams,
    getPowertronicCatalog(),
    getPowertronicAccessories(),
    getStoreSettings(),
    getPowertronicImages(),
  ]);
  const productName = POWERTRONIC.productName;
  // Onespot-hosted (UPLOADED) photos only; with none, every section renders exactly as before.
  const ecuImages = images[POWERTRONIC.productSku] ?? [];
  const galleryName = `${POWERTRONIC.brandName} ${productName}`;
  const makers = catalog.manufacturers;
  const modelCount = makers.reduce((n, m) => n + m.models.length, 0);
  const features = C.features;
  const specs = C.specifications;
  const bothPending = features.length === 0 && specs.length === 0;

  return (
    <>
      {/* 1 — HERO */}
      <section aria-labelledby="pt-hero-title" className="relative isolate overflow-hidden border-b border-line bg-ink">
        <TechGrid />
        <div aria-hidden="true" className="absolute -right-40 -top-40 -z-10 size-[36rem] rounded-full bg-brand/10 blur-3xl" />
        <div className="container-x grid items-center gap-12 pb-16 pt-14 sm:pb-24 sm:pt-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:pb-28">
          <div>
            <Breadcrumbs className="mb-10" items={[{ label: "Brands", href: "/brands" }, { label: "PowerTRONIC" }]} />
            <p className="eyebrow mb-6 animate-in fade-in slide-in-from-bottom-2 duration-700" style={{ animationFillMode: "both" }}>
              {C.hero.eyebrow}
            </p>
            <h1
              id="pt-hero-title"
              className="display text-[clamp(2.75rem,6.2vw,6rem)] animate-in fade-in slide-in-from-bottom-6 duration-700"
              style={{ animationDelay: "100ms", animationFillMode: "both" }}
            >
              {C.hero.title.split(" ").map((word, i, all) => (
                <span key={`${word}-${i}`} className={cn("block", i === all.length - 1 && all.length > 1 && "text-brand")}>
                  {word}
                </span>
              ))}
            </h1>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700" style={{ animationDelay: "250ms", animationFillMode: "both" }}>
              <p className="mt-8 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">{C.hero.subtitle}</p>
              <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="brand" size="xl">
                  <a href={`#${SELECTOR_ID}`}>
                    Check compatibility <ArrowRight data-icon="inline-end" />
                  </a>
                </Button>
                <Button asChild variant="outline-light" size="xl">
                  <a href={`#${ENQUIRY_ID}`}>Installation enquiry</a>
                </Button>
              </div>
            </div>
          </div>
          <div className="relative">
            {ecuImages[0] ? <HeroProductImage image={ecuImages[0]} name={galleryName} /> : <MapMesh className="mx-auto max-w-xl" />}
            {makers.length > 0 && (
              <dl className="mt-8 grid grid-cols-2 border-t border-line">
                <div className="border-r border-line pr-4 pt-5">
                  <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Manufacturers listed</dt>
                  <dd className="mt-2 font-heading text-4xl font-bold tabular-nums">{makers.length}</dd>
                </div>
                <div className="pl-5 pt-5">
                  <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Models listed</dt>
                  <dd className="mt-2 font-heading text-4xl font-bold tabular-nums">{modelCount}</dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      </section>

      {/* 2 — OVERVIEW */}
      <section aria-labelledby="pt-overview-title" className="py-20 sm:py-28">
        <div className="container-x grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-24">
          <SectionHead n={1} eyebrow="Overview" title="What it is" id="pt-overview-title" />
          <Reveal delay={0.05} className="space-y-6 text-base leading-relaxed text-text-muted sm:text-lg lg:pt-16">
            {C.overview.map((p, i) => (
              <p key={i} className={cn(i === 0 && "font-heading text-xl font-medium leading-snug tracking-tight text-white sm:text-2xl")}>
                {p}
              </p>
            ))}
          </Reveal>
        </div>
        {ecuImages.length > 0 && (
          <div className="container-x mt-16 grid gap-8 sm:mt-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-24">
            <Reveal>
              <p className="eyebrow mb-4">Product gallery</p>
              <h3 className="font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">{galleryName}</h3>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-text-muted">
                Official Race Dynamics product photos. Select an image to view it full screen.
              </p>
            </Reveal>
            <Reveal delay={0.05}>
              <ProductGallery
                images={ecuImages}
                name={galleryName}
                fit="contain"
                preload={false}
                sizes="(min-width: 1440px) 690px, (min-width: 1024px) 48vw, 100vw"
              />
            </Reveal>
          </div>
        )}
      </section>

      {/* 3 + 4 — ECU FEATURES · TECHNICAL SPECIFICATIONS */}
      {bothPending ? (
        <section aria-label="Features and specifications" className="border-t border-line bg-surface/40 py-20 sm:py-28">
          <div className="container-x grid gap-16 lg:grid-cols-2 lg:gap-12">
            <div>
              <SectionHead n={2} eyebrow="ECU features" title="Features" id="pt-features-title" />
              <PendingPanel text="Features will be listed here once confirmed with Race Dynamics. Until then, see the official product information." />
            </div>
            <div>
              <SectionHead n={3} eyebrow="Technical specifications" title="Specifications" id="pt-specs-title" />
              <PendingPanel text="Specifications will be listed here once confirmed with Race Dynamics. Until then, see the official product information." />
            </div>
          </div>
        </section>
      ) : (
        <>
          <section aria-labelledby="pt-features-title" className="border-t border-line bg-surface/40 py-20 sm:py-28">
            <div className="container-x">
              <SectionHead n={2} eyebrow="ECU features" title="Features" id="pt-features-title" />
              {features.length ? (
                <ul className="mt-14 grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
                  {features.map((f, i) => (
                    <li key={f.title} className="bg-ink">
                      <Reveal delay={(i % 3) * 0.06} className="flex h-full flex-col p-6 sm:p-8">
                        <span className="font-heading text-sm font-semibold tabular-nums text-brand">{pad(i + 1)}</span>
                        <span aria-hidden="true" className="mt-4 block h-[2px] w-8 bg-brand" />
                        <h3 className="mt-5 font-heading text-xl font-bold uppercase tracking-tight">{f.title}</h3>
                        <p className="mt-3 flex-1 text-sm leading-relaxed text-text-muted">{f.body}</p>
                        <a
                          href={f.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-5 inline-flex items-center gap-1.5 text-xs text-text-muted transition-colors hover:text-white"
                        >
                          Source: Race Dynamics <ExternalLink className="size-3" aria-hidden="true" />
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </Reveal>
                    </li>
                  ))}
                </ul>
              ) : (
                <PendingPanel text="Features will be listed here once confirmed with Race Dynamics. Until then, see the official product information." />
              )}
            </div>
          </section>
          <section aria-labelledby="pt-specs-title" className="border-t border-line py-20 sm:py-28">
            <div className="container-x">
              <SectionHead n={3} eyebrow="Technical specifications" title="Specifications" id="pt-specs-title" />
              {specs.length ? (
                <Reveal delay={0.05}>
                  <dl className="mt-14 divide-y divide-line border-y border-line">
                    {specs.map((s) => (
                      <div key={s.label} className="grid gap-2 py-5 sm:grid-cols-[1fr_2fr] sm:gap-8">
                        <dt className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-text-muted">{s.label}</dt>
                        <dd className="text-base">
                          {s.value}{" "}
                          <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-text-muted hover:text-white">
                            <ExternalLink className="size-3" aria-hidden="true" />
                            <span className="sr-only">Source (opens in a new tab)</span>
                          </a>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </Reveal>
              ) : (
                <PendingPanel text="Specifications will be listed here once confirmed with Race Dynamics. Until then, see the official product information." />
              )}
            </div>
          </section>
        </>
      )}

      {/* 5 — COMPATIBILITY SELECTOR */}
      <section id={SELECTOR_ID} aria-labelledby="pt-selector-title" className="relative isolate scroll-mt-20 overflow-hidden border-t border-line bg-ink py-20 sm:py-28">
        <TechGrid className="opacity-25" />
        <div className="container-x">
          <SectionHead n={4} eyebrow="Compatibility" title="Check your motorcycle" id="pt-selector-title">
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">
              Choose your manufacturer, model and model year. Models are listed exactly as they appear on our PowerTRONIC reference list.
            </p>
          </SectionHead>
          <div className="mt-12">
            <CompatibilitySelector
              manufacturers={makers}
              productName={productName}
              whatsappNumber={settings.whatsappNumber}
              initial={{ make: first(sp.make), model: first(sp.model), year: first(sp.year) }}
            />
          </div>
        </div>
      </section>

      {/* 6 — COMPATIBLE MOTORCYCLES */}
      <section aria-labelledby="pt-list-title" className="border-t border-line bg-surface/40 py-20 sm:py-28">
        <div className="container-x">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead n={5} eyebrow="Motorcycles" title="On the list" id="pt-list-title">
              <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted">
                Every motorcycle on our PowerTRONIC reference list, by manufacturer. &ldquo;To be confirmed&rdquo; means our team confirms the
                exact fitment with you before you order.
              </p>
            </SectionHead>
            {makers.length > 0 && (
              <Button asChild variant="outline-light" size="lg" className="self-start lg:self-auto">
                <Link href={POWERTRONIC.listPath}>
                  All PowerTRONIC listings <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            )}
          </div>
          {makers.length > 0 ? (
            <ul className="mt-14 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
              {makers.map((m) => {
                const records = m.models.reduce((n, x) => n + x.records.length, 0);
                return (
                  <li key={m.slug} className="bg-ink">
                    <Link
                      href={collectionHref({ make: m.slug })}
                      className="group flex h-full flex-col justify-between gap-6 p-5 transition-colors hover:bg-surface sm:p-6"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-heading text-base font-bold uppercase leading-tight tracking-tight sm:text-lg">{m.name}</span>
                        <ArrowUpRight
                          className="size-4 shrink-0 text-text-muted transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="text-xs text-text-muted">
                        <span className="font-heading text-2xl font-bold tabular-nums text-white">{m.models.length}</span>{" "}
                        {m.models.length === 1 ? "model" : "models"}
                        {records !== m.models.length && <> · {records} listings</>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-12 rounded-md border border-dashed border-line p-6 text-text-muted">
              The motorcycle list is being prepared. {POWERTRONIC.notFoundMessage}
            </p>
          )}
        </div>
      </section>

      {/* 7 — ACCESSORIES */}
      <section aria-labelledby="pt-acc-title" className="border-t border-line py-20 sm:py-28">
        <div className="container-x">
          <SectionHead n={6} eyebrow="Accessories" title="Add-ons" id="pt-acc-title">
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-text-muted">
              Optional PowerTRONIC accessories. Compatibility with your motorcycle and unit is confirmed by our team before you order.
            </p>
          </SectionHead>
          <ul className="mt-14 grid gap-4 md:grid-cols-2">
            {accessories.map((a, i) => (
              <li key={a.sku}>
                <Reveal delay={i * 0.06} className="h-full">
                  <article className="relative flex h-full flex-col justify-between gap-10 overflow-hidden rounded-md border border-line bg-surface p-6 sm:p-8">
                    <span aria-hidden="true" className="absolute right-6 top-4 font-heading text-[7rem] font-bold leading-none text-white/[0.04] sm:text-[9rem]">
                      {pad(i + 1)}
                    </span>
                    {(images[a.sku]?.length ?? 0) > 0 && (
                      <div className="relative -mb-4">
                        <AccessoryMedia images={images[a.sku]} name={`${POWERTRONIC.brandName} ${a.name}`} />
                      </div>
                    )}
                    <div className="relative">
                      <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">Race Dynamics</p>
                      <h3 className="mt-3 font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">{a.name}</h3>
                      <p className="mt-3 text-sm text-text-muted">Compatibility confirmed by our team.</p>
                    </div>
                    <div className="relative flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <p className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Onespot price</p>
                        <p className="mt-1 font-heading text-xl font-bold tabular-nums">{a.price ? formatINR(a.price) : "Price on request"}</p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        {a.href && (
                          <Button asChild variant="outline-light" size="lg">
                            <Link href={a.href}>View</Link>
                          </Button>
                        )}
                        <WhatsAppButton
                          whatsappNumber={settings.whatsappNumber}
                          variant="brand"
                          label="Enquire"
                          message={`Hi Onespot Automotive, I'd like to enquire about the Race Dynamics ${a.name}. My motorcycle is: `}
                        />
                      </div>
                    </div>
                  </article>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 8 — INSTALLATION ENQUIRY */}
      <section id={ENQUIRY_ID} aria-labelledby="pt-install-title" className="scroll-mt-20 border-t border-line bg-surface/40 py-20 sm:py-28">
        <div className="container-x grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
          <div>
            <SectionHead n={7} eyebrow="Installation" title={C.installation.heading} id="pt-install-title" />
            <Reveal delay={0.05} className="mt-8 max-w-lg space-y-4 text-base leading-relaxed text-text-muted">
              {C.installation.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              <ol className="!mt-10 space-y-4 border-l border-line pl-6">
                {["Tell us your motorcycle and year", "We confirm the exact PowerTRONIC fitment", "You get a quote before any work starts"].map((s, i) => (
                  <li key={s} className="flex gap-4 text-sm text-white">
                    <span className="font-heading font-semibold tabular-nums text-brand">{pad(i + 1)}</span>
                    {s}
                  </li>
                ))}
              </ol>
              <div className="!mt-10">
                <WhatsAppButton
                  whatsappNumber={settings.whatsappNumber}
                  variant="outline-light"
                  label="Message us on WhatsApp"
                  message="Hi Onespot Automotive, I'd like to enquire about a Race Dynamics PowerTRONIC installation for my motorcycle."
                />
              </div>
            </Reveal>
          </div>
          <Reveal delay={0.08}>
            <InstallationEnquiryForm initialBike={first(sp.bike)} />
          </Reveal>
        </div>
      </section>

      {/* 9 — FAQs */}
      <section aria-labelledby="pt-faq-title" className="border-t border-line py-20 sm:py-28">
        <div className="container-x grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
          <SectionHead n={8} eyebrow="FAQs" title="Questions" id="pt-faq-title" />
          <Reveal delay={0.05}>
            <Accordion type="single" collapsible className="border-t border-line">
              {C.faqs.map((f, i) => (
                <AccordionItem key={f.q} value={`faq-${i}`} className="border-b border-line">
                  <AccordionTrigger className="rounded-none py-6 font-heading text-lg font-semibold tracking-tight hover:no-underline hover:text-brand sm:text-xl">
                    {f.q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-6 text-base leading-relaxed text-text-muted">
                    <p>{f.a}</p>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>

      {/* 10 — OFFICIAL MANUFACTURER REFERENCE */}
      <section aria-labelledby="pt-ref-title" className="relative isolate overflow-hidden border-t border-line bg-ink py-20 sm:py-24">
        <TechGrid className="opacity-20" />
        <div className="container-x grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-end">
          <div>
            <p className="eyebrow mb-6">
              <span className="tabular-nums">{pad(9)}</span> · Official reference
            </p>
            <h2 id="pt-ref-title" className="font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">
              From Race Dynamics
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-text-muted sm:text-base">{C.officialReference.note}</p>
            {C.officialReference.checkedAt && (
              <p className="mt-3 text-xs text-text-muted">Last checked {formatDate(C.officialReference.checkedAt)}</p>
            )}
          </div>
          <OfficialLinks className="lg:justify-end" />
        </div>
      </section>
    </>
  );
}
