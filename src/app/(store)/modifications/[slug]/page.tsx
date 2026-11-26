import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { EnquiryForm } from "@/components/contact/enquiry-form";
import { ImageGrid } from "@/components/modifications/image-grid";
import { DemoBadge } from "@/components/shared/demo-badge";
import { PageHeader } from "@/components/shared/page-header";
import { Reveal } from "@/components/shared/reveal";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { imageUrl } from "@/lib/format";
import { getStoreSettings } from "@/lib/settings";
import { absoluteUrl } from "@/lib/site";
import { generalEnquiryMessage } from "@/lib/whatsapp";
import { getModificationBySlug, getModifications } from "@/services/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/modifications/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const mod = await getModificationBySlug(slug);
  if (!mod) return { title: "Build not found" };
  return {
    title: `${mod.title} — ${mod.bikeMake} ${mod.bikeModel}`,
    description: mod.summary,
    openGraph: {
      title: mod.title,
      description: mod.summary,
      url: absoluteUrl(`/modifications/${mod.slug}`),
      images: [imageUrl(mod.coverImage, 1200)],
    },
  };
}

export default async function ModificationPage({ params }: PageProps<"/modifications/[slug]">) {
  const { slug } = await params;
  const [mod, all, settings] = await Promise.all([getModificationBySlug(slug), getModifications(), getStoreSettings()]);
  if (!mod) notFound();

  const i = all.findIndex((m) => m.slug === slug);
  const prev = all.length > 1 ? all[(i - 1 + all.length) % all.length] : null;
  const next = all.length > 1 ? all[(i + 1) % all.length] : null;
  const bike = `${mod.bikeMake} ${mod.bikeModel}`;
  const paragraphs = mod.description.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const gallery = mod.images.length ? mod.images : [{ url: mod.coverImage, alt: mod.title }];

  return (
    <>
      <PageHeader
        eyebrow={mod.buildType}
        title={mod.title}
        description={mod.summary}
        image={mod.coverImage}
        imageAlt={`${mod.title} on a ${bike}`}
        breadcrumbs={[{ label: "Modifications", href: "/modifications" }, { label: mod.title }]}
        className="flex min-h-[60vh] flex-col justify-end"
      >
        <dl className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
          <div>
            <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Bike</dt>
            <dd className="mt-1 font-medium">{bike}</dd>
          </div>
          <div>
            <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Build type</dt>
            <dd className="mt-1 font-medium">{mod.buildType}</dd>
          </div>
          {mod.durationDays && (
            <div>
              <dt className="font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Duration</dt>
              <dd className="mt-1 inline-flex items-center gap-1.5 font-medium">
                <Clock className="size-3.5" aria-hidden="true" />
                {mod.durationDays} {mod.durationDays === 1 ? "day" : "days"}
              </dd>
            </div>
          )}
          {mod.isSample && <DemoBadge label="Sample build" />}
        </dl>
      </PageHeader>

      <section aria-label="Build details" className="py-20 sm:py-24">
        <div className="container-x grid gap-14 lg:grid-cols-[1.4fr_1fr] lg:gap-20">
          <Reveal>
            <p className="eyebrow mb-4">The build</p>
            <h2 className="display text-3xl sm:text-4xl">About this build</h2>
            <div className="mt-6 max-w-2xl space-y-5 text-base leading-relaxed text-text-muted">
              {paragraphs.length ? paragraphs.map((p, n) => <p key={n}>{p}</p>) : <p>{mod.summary}</p>}
            </div>
          </Reveal>

          <Reveal delay={0.05}>
            <div className="rounded-md border border-line bg-surface p-6 sm:p-8">
              <h2 className="font-heading text-sm font-semibold uppercase tracking-[0.18em]">Parts used</h2>
              {mod.partsUsed.length === 0 ? (
                <p className="mt-4 text-sm text-text-muted">Parts list to be confirmed.</p>
              ) : (
                <ul className="mt-5 divide-y divide-line">
                  {mod.partsUsed.map((part) => (
                    <li key={part}>
                      <Link
                        href={`/shop?q=${encodeURIComponent(part)}`}
                        className="group flex items-center justify-between gap-3 py-3 text-sm transition-colors hover:text-brand"
                      >
                        {part}
                        <ArrowRight className="size-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-brand" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-5 text-[11px] leading-relaxed text-text-muted">Links search the shop. Sample parts may not match exactly.</p>
            </div>
          </Reveal>
        </div>
      </section>

      <section aria-label="Build gallery" className="border-t border-line bg-surface/40 py-20 sm:py-24">
        <div className="container-x">
          <p className="eyebrow mb-4">Gallery</p>
          <h2 className="display text-3xl sm:text-4xl">Details</h2>
          <ImageGrid images={gallery} title={`${mod.title} gallery`} className="mt-10" />
        </div>
      </section>

      <section aria-label="Plan a similar build" className="border-t border-line py-20 sm:py-28">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.2fr]">
          <Reveal>
            <p className="eyebrow mb-4">Your turn</p>
            <h2 className="display text-4xl sm:text-5xl">
              Plan a similar build<span className="text-brand">.</span>
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-text-muted">
              Tell us about your bike and what you want. We will come back with parts, a timeline and a quote.
            </p>
            <div className="mt-8">
              <WhatsAppButton
                whatsappNumber={settings.whatsappNumber}
                message={generalEnquiryMessage(`a build like "${mod.title}"`)}
                label="Chat on WhatsApp"
                variant="outline-light"
                size="lg"
              />
            </div>
          </Reveal>
          <EnquiryForm
            type="MODIFICATION"
            idPrefix="mod"
            defaultBikeModel={bike}
            defaultSubject={`Build enquiry: ${mod.title}`}
            defaultMessage={`I'd like to plan a build similar to "${mod.title}".`}
            submitLabel="Send build enquiry"
            successTitle="Build enquiry sent"
            messageLabel="What would you like done?"
          />
        </div>
      </section>

      {prev && next && (
        <nav aria-label="More builds" className="grid border-t border-line md:grid-cols-2">
          <Link
            href={`/modifications/${prev.slug}`}
            className="group flex items-center gap-4 border-b border-line p-6 transition-colors hover:bg-surface md:border-b-0 md:border-r sm:p-10"
          >
            <ArrowLeft className="size-5 shrink-0 text-text-muted transition-transform group-hover:-translate-x-1 group-hover:text-brand" aria-hidden="true" />
            <span>
              <span className="block font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Previous build</span>
              <span className="mt-1 block font-heading text-lg font-bold uppercase tracking-tight">{prev.title}</span>
            </span>
          </Link>
          <Link
            href={`/modifications/${next.slug}`}
            className="group flex items-center justify-end gap-4 p-6 text-right transition-colors hover:bg-surface sm:p-10"
          >
            <span>
              <span className="block font-heading text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Next build</span>
              <span className="mt-1 block font-heading text-lg font-bold uppercase tracking-tight">{next.title}</span>
            </span>
            <ArrowRight className="size-5 shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-brand" aria-hidden="true" />
          </Link>
        </nav>
      )}
    </>
  );
}
