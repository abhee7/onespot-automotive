import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { SpecList } from "@/components/ecu/spec-list";
import { CompatibilitySelector } from "@/components/powertronic/compatibility-selector";
import { InstallationEnquiryForm } from "@/components/powertronic/installation-enquiry-form";
import { AccessoryMedia } from "@/components/powertronic/product-media";
import { collectionHref, type GenFilter } from "@/components/powertronic/collection";
import { ENQUIRY_ID, SELECTOR_ID } from "@/components/powertronic/shared";
import { ProductGallery } from "@/components/product-detail/product-gallery";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { MediaFrame } from "@/components/shared/media-frame";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { SectionHeading } from "@/components/shared/section-heading";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { POWERTRONIC_CONTENT as C } from "@/content/powertronic";
import { GENERATION_TBC, POWERTRONIC, PRICE_ON_REQUEST, customerFitmentView } from "@/lib/powertronic/constants";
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

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The wording of the status customers see on a listing that is not verified yet
const NEEDS_CONFIRMATION = customerFitmentView({ status: "NEEDS_VERIFICATION", isActive: true }).label;

function OfficialLinks({ className }: { className?: string }) {
  return (
    <ul className={cn("grid gap-x-8 sm:grid-cols-2", className)}>
      {C.officialReference.links.map((l) => (
        <li key={l.url}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 items-center justify-between gap-3 border-b border-line py-2 text-[0.9375rem] transition-colors hover:border-brand hover:text-brand"
          >
            <span>
              {l.label}
              <span className="sr-only"> (opens in a new tab)</span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function PendingPanel({ text }: { text: string }) {
  return (
    <div className="mt-10 rounded-panel border border-line p-6 sm:p-8">
      <p className="type-body max-w-xl text-text-muted">{text}</p>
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
  // Onespot-hosted (UPLOADED) photos only; with none, the page has no product photos.
  const ecuImages = images[POWERTRONIC.productSku] ?? [];
  const galleryName = `${POWERTRONIC.brandName} ${productName}`;
  const makers = catalog.manufacturers;
  const modelCount = makers.reduce((n, m) => n + m.models.length, 0);
  const records = makers.flatMap((m) => m.models.flatMap((x) => x.records));
  // Real counts of the records: a generation is counted only where it is verified
  const generations = (
    [
      { gen: "v4", title: "PowerTRONIC V4", text: "Listings where the V4 unit is verified for the motorcycle.", n: records.filter((r) => r.generation === "V4").length },
      { gen: "v3", title: "PowerTRONIC V3", text: "Listings where the V3 unit is verified for the motorcycle.", n: records.filter((r) => r.generation === "V3").length },
      { gen: "tbc", title: GENERATION_TBC, text: "The generation is not verified yet, so we confirm the right unit with you before you order.", n: records.filter((r) => r.generation === null).length },
    ] satisfies { gen: GenFilter; title: string; text: string; n: number }[]
  ).filter((g) => g.n > 0);

  return (
    <>
      <section aria-labelledby="pt-hero-title" className="border-b border-line bg-ink-2">
        <div className="container-x grid items-center gap-x-16 gap-y-10 pb-12 pt-10 sm:pb-16 sm:pt-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pb-20">
          <div>
            <Breadcrumbs className="mb-8 lg:mb-12" items={[{ label: "Brands", href: "/brands" }, { label: "PowerTRONIC" }]} />
            <p className="eyebrow mb-4">{C.hero.eyebrow}</p>
            <h1 id="pt-hero-title" className="display type-h1 break-normal">
              {C.hero.title}
            </h1>
            <p className="type-lead mt-6 max-w-xl text-text-muted">{C.hero.subtitle}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="brand" size="xl">
                <a href={`#${SELECTOR_ID}`}>
                  Check compatibility <ArrowRight data-icon="inline-end" />
                </a>
              </Button>
              <Button asChild variant="outline-light" size="xl">
                <a href={`#${ENQUIRY_ID}`}>Installation enquiry</a>
              </Button>
            </div>
            {makers.length > 0 && (
              <p className="type-small mt-6 text-text-muted">
                <span className="tabular-nums text-white">{count(modelCount, "model")}</span> from{" "}
                <span className="tabular-nums text-white">{count(makers.length, "manufacturer")}</span> on our list.
              </p>
            )}
          </div>
          {ecuImages[0] && (
            <MediaFrame
              src={ecuImages[0].url}
              alt={ecuImages[0].alt || galleryName}
              ratio="4/3"
              fit="plinth"
              preload
              sizes="(min-width: 1440px) 650px, (min-width: 1024px) 46vw, 100vw"
              maxWidth={1400}
              className="rounded-panel"
              imageClassName="p-6 sm:p-10"
            />
          )}
        </div>
      </section>

      {/* Overview */}
      <Section aria-labelledby="pt-overview-title">
        <div className={cn("grid grid-cols-1 gap-x-20 gap-y-12", ecuImages.length > 0 && "lg:grid-cols-2")}>
          <div>
            <SectionHeading eyebrow="Overview" title="What it is" id="pt-overview-title" />
            <div className="mt-8 max-w-xl space-y-5">
              {C.overview.map((p, i) => (
                <p key={i} className={i === 0 ? "type-lead" : "type-body text-text-muted"}>
                  {p}
                </p>
              ))}
            </div>
          </div>
          {ecuImages.length > 0 && (
            <Reveal>
              <h3 className="sr-only">Product gallery</h3>
              {/* the hero already shows the first photo */}
              <ProductGallery images={[...ecuImages.slice(1), ecuImages[0]]} name={galleryName} fit="contain" preload={false} sizes="(min-width: 1440px) 630px, (min-width: 1024px) 46vw, 100vw" />
              <p className="type-small mt-4 text-text-muted">Official Race Dynamics product photos. Select an image to view it full screen.</p>
            </Reveal>
          )}
        </div>
      </Section>

      {/* Compatibility selector */}
      <Section id={SELECTOR_ID} aria-labelledby="pt-selector-title" tone="ink-2" className="scroll-mt-16">
        <SectionHeading
          eyebrow="Compatibility"
          title="Check your motorcycle"
          id="pt-selector-title"
          description="Choose your manufacturer, model and model year. Models are listed exactly as they appear on our PowerTRONIC reference list."
        />
        <div className="mt-10">
          <CompatibilitySelector
            manufacturers={makers}
            productName={productName}
            whatsappNumber={settings.whatsappNumber}
            initial={{ make: first(sp.make), model: first(sp.model), year: first(sp.year) }}
          />
        </div>
      </Section>

      {/* Motorcycles on the list, and the ECU generations */}
      <Section aria-labelledby="pt-list-title">
        <SectionHeading
          eyebrow="Motorcycles"
          title="On the list"
          id="pt-list-title"
          description={`Every motorcycle on our PowerTRONIC reference list, by manufacturer. "${NEEDS_CONFIRMATION}" on a listing means our team confirms the exact fitment with you before you order.`}
          action={makers.length > 0 ? { href: POWERTRONIC.listPath, label: "All PowerTRONIC listings" } : undefined}
        />
        {makers.length > 0 ? (
          <ul className="mt-10 grid gap-x-10 border-t border-line sm:mt-12 sm:grid-cols-2 lg:grid-cols-3">
            {makers.map((m) => {
              const listings = m.models.reduce((n, x) => n + x.records.length, 0);
              return (
                <li key={m.slug}>
                  <Link
                    href={collectionHref({ make: m.slug })}
                    className="group flex min-h-16 items-center justify-between gap-4 border-b border-line py-3 transition-colors hover:border-brand"
                  >
                    <span className="type-h4 transition-colors group-hover:text-brand">{m.name}</span>
                    <span className="flex shrink-0 items-center gap-3 text-sm tabular-nums text-text-muted">
                      {count(m.models.length, "model")}
                      {listings !== m.models.length && `, ${listings} listings`}
                      <ArrowRight className="size-4 transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="type-body mt-10 rounded-panel border border-line p-6 text-text-muted">The motorcycle list is being prepared. {POWERTRONIC.notFoundMessage}</p>
        )}

        {generations.length > 0 && (
          <div className="mt-14 grid grid-cols-1 gap-x-16 gap-y-8 sm:mt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div>
              <h3 className="type-h3">V3 or V4?</h3>
              <p className="type-body mt-3 max-w-md text-text-muted">
                PowerTRONIC has more than one ECU generation. A listing names one only once it is verified for that motorcycle; we never assume it.
              </p>
            </div>
            <ul className="grid gap-4 md:grid-cols-3">
              {generations.map((g) => (
                <li key={g.gen} className="card-surface card-link group relative flex flex-col p-5 sm:p-6">
                  <p className="font-heading text-4xl font-semibold tabular-nums tracking-tight">{g.n}</p>
                  <h4 className="type-h4 mt-3">
                    <Link
                      href={collectionHref({ gen: g.gen })}
                      className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand"
                    >
                      {g.title}
                    </Link>
                  </h4>
                  <p className="type-small mt-2 text-text-muted">{g.text}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      {/* Features */}
      <Section aria-labelledby="pt-features-title" tone="ink-2">
        <SectionHeading eyebrow="ECU features" title="What it does" id="pt-features-title" />
        {C.features.length ? (
          <ul className="mt-10 grid gap-x-12 gap-y-10 sm:mt-14 sm:grid-cols-2 lg:grid-cols-3">
            {C.features.map((f) => (
              <li key={f.title} className="flex flex-col border-t border-line-strong pt-5">
                <h3 className="type-h4">{f.title}</h3>
                <p className="mt-2.5 flex-1 text-[0.9375rem] leading-relaxed text-text-muted">{f.body}</p>
                <a
                  href={f.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex min-h-11 w-fit items-center gap-1.5 text-[0.8125rem] text-text-muted underline-offset-4 transition-colors hover:text-white hover:underline"
                >
                  Source: Race Dynamics <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <PendingPanel text="Features will be listed here once confirmed with Race Dynamics. Until then, see the official product information." />
        )}
      </Section>

      {/* Specifications */}
      <Section aria-labelledby="pt-specs-title">
        <div className="grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <SectionHeading eyebrow="Technical specifications" title="Specifications" id="pt-specs-title" className="lg:sticky lg:top-28 lg:self-start" />
          {C.specifications.length ? (
            <SpecList rows={C.specifications} />
          ) : (
            <PendingPanel text="Specifications will be listed here once confirmed with Race Dynamics. Until then, see the official product information." />
          )}
        </div>
      </Section>

      {/* Accessories */}
      <Section aria-labelledby="pt-acc-title" tone="ink-2">
        <SectionHeading
          eyebrow="Accessories"
          title="Add-ons"
          id="pt-acc-title"
          description="Optional PowerTRONIC accessories. Compatibility with your motorcycle and unit is confirmed by our team before you order."
        />
        <ul className="mt-10 grid gap-5 sm:mt-14 md:grid-cols-2">
          {accessories.map((a) => (
            <li key={a.sku} className="card-surface flex flex-col overflow-hidden">
              <AccessoryMedia images={images[a.sku] ?? []} name={`${POWERTRONIC.brandName} ${a.name}`} />
              <div className="flex flex-1 flex-col p-5 sm:p-7">
                <p className="type-small text-text-muted">Race Dynamics</p>
                <h3 className="type-h3 mt-1">{a.name}</h3>
                <p className="type-small mt-2 text-text-muted">Compatibility confirmed by our team.</p>
                <div className="mt-auto flex flex-col gap-5 pt-7 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <p className="type-label text-text-muted">Onespot price</p>
                    <p className="mt-1 font-heading text-xl font-semibold tabular-nums">{a.price ? formatINR(a.price) : PRICE_ON_REQUEST}</p>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    {a.href && (
                      <Button asChild variant="surface" size="lg">
                        <Link href={a.href}>
                          View<span className="sr-only"> {a.name}</span>
                        </Link>
                      </Button>
                    )}
                    <WhatsAppButton
                      whatsappNumber={settings.whatsappNumber}
                      variant={a.href ? "ghost" : "surface"}
                      label="Enquire"
                      message={`Hi Onespot Automotive, I'd like to enquire about the Race Dynamics ${a.name}. My motorcycle is: `}
                    />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {/* Installation enquiry */}
      <Section id={ENQUIRY_ID} aria-labelledby="pt-install-title" className="scroll-mt-16">
        <div className="grid grid-cols-1 gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div>
            <SectionHeading eyebrow="Installation" title={C.installation.heading} id="pt-install-title" />
            <div className="type-body mt-6 max-w-xl space-y-4 text-text-muted">
              {C.installation.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <ol className="mt-8 max-w-xl border-t border-line">
              {["Tell us your motorcycle and year", "We confirm the exact PowerTRONIC fitment", "You get a quote before any work starts"].map((s, i) => (
                <li key={s} className="flex gap-4 border-b border-line py-3.5 text-[0.9375rem]">
                  <span aria-hidden="true" className="font-heading font-semibold tabular-nums text-brand">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
            <WhatsAppButton
              className="mt-8"
              whatsappNumber={settings.whatsappNumber}
              variant="outline-light"
              label="Message us on WhatsApp"
              message="Hi Onespot Automotive, I'd like to enquire about a Race Dynamics PowerTRONIC installation for my motorcycle."
            />
          </div>
          <InstallationEnquiryForm initialBike={first(sp.bike)} />
        </div>
      </Section>

      {/* FAQs */}
      <Section aria-labelledby="pt-faq-title" tone="ink-2">
        <div className="grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <SectionHeading eyebrow="FAQs" title="Questions" id="pt-faq-title" className="lg:sticky lg:top-28 lg:self-start" />
          <Accordion type="single" collapsible className="border-t border-line">
            {C.faqs.map((f, i) => (
              <AccordionItem key={f.q} value={`faq-${i}`} className="border-b border-line">
                <AccordionTrigger className="type-h4 gap-6 py-5 hover:text-brand hover:no-underline">{f.q}</AccordionTrigger>
                <AccordionContent className="type-body max-w-2xl pb-6 text-text-muted">
                  <p>{f.a}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </Section>

      {/* Official manufacturer reference */}
      <Section aria-labelledby="pt-ref-title" space="sm">
        <div className="grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-2">
          <div>
            <h2 id="pt-ref-title" className="type-h3">
              From Race Dynamics
            </h2>
            <p className="mt-4 max-w-xl text-[0.9375rem] leading-relaxed text-text-muted">{C.officialReference.note}</p>
            {C.officialReference.checkedAt && (
              <p className="mt-3 text-[0.8125rem] text-text-muted">Last checked {formatDate(C.officialReference.checkedAt)}</p>
            )}
          </div>
          <OfficialLinks className="content-start border-t border-line" />
        </div>
      </Section>
    </>
  );
}
