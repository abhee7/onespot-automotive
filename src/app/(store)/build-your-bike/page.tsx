import type { Metadata } from "next";
import { BikeActions } from "@/components/bike/bike-actions";
import { BikeEmpty } from "@/components/bike/bike-empty";
import { BikeBuilder } from "@/components/build/bike-builder";
import { BUILD_PATH } from "@/components/build/build-href";
import { getBuildGroups } from "@/components/build/build-items";
import { BuildStart } from "@/components/build/build-start";
import { PageHeader } from "@/components/shared/page-header";
import { getStoreSettings } from "@/lib/settings";
import { getBikeBrands, getBikeSelection } from "@/services/catalog";

export const dynamic = "force-dynamic";

const DESCRIPTION = "Pick your motorcycle, choose from the parts listed for it and see an estimated total before you order.";

export const metadata: Metadata = {
  title: "Build your bike",
  description: DESCRIPTION,
  alternates: { canonical: BUILD_PATH },
  openGraph: { title: "Build your bike | Onespot Automotive", description: DESCRIPTION, url: BUILD_PATH },
};

const STEPS = [
  { title: "Pick your motorcycle", text: "Manufacturer, model and year. It is saved in My Garage on this device." },
  { title: "Choose the parts", text: "You see the products listed for that motorcycle, by category, with their current price and stock." },
  { title: "Check the estimate", text: "Add the parts to your cart, or send us the list and we confirm fitment before you order." },
];

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function BuildYourBikePage({ searchParams }: PageProps<"/build-your-bike">) {
  const sp = await searchParams;
  const [make, model, year] = [first(sp.make), first(sp.model), first(sp.year)];
  const asked = !!(make || model || year);
  const [brands, settings, sel] = await Promise.all([
    getBikeBrands(),
    getStoreSettings(),
    make && model && /^\d{4}$/.test(year) ? getBikeSelection(make, model, Number(year)) : null,
  ]);

  if (!sel) {
    return (
      <>
        <PageHeader
          eyebrow="Build your bike"
          title="Plan your build"
          description={asked ? "We could not find that motorcycle. Choose yours to see the parts listed for it." : DESCRIPTION}
          breadcrumbs={[{ label: "Build your bike" }]}
        >
          <BuildStart brands={brands} />
        </PageHeader>
        <section aria-labelledby="build-steps-title" className="container-x section-y-sm">
          <h2 id="build-steps-title" className="type-h3">
            How it works
          </h2>
          <ol className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t border-line-strong pt-5">
                <p className="type-h4">
                  <span aria-hidden="true" className="mr-3 tabular-nums text-brand">
                    {i + 1}
                  </span>
                  {s.title}
                </p>
                <p className="mt-2 max-w-sm text-[0.9375rem] leading-relaxed text-text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </>
    );
  }

  const label = `${sel.brand.name} ${sel.model.model} ${sel.year}`;
  const groups = await getBuildGroups(sel.model.slug, sel.year);

  return (
    <>
      <PageHeader eyebrow="Build your bike" title={label} breadcrumbs={[{ label: "Build your bike", href: BUILD_PATH }, { label }]}>
        <BikeActions selection={sel} brands={brands} target="build" />
      </PageHeader>
      <div className="container-x section-y-sm">
        {groups.length === 0 ? (
          <BikeEmpty bikeLabel={label} whatsappNumber={settings.whatsappNumber} />
        ) : (
          <BikeBuilder key={label} motorcycleSlug={sel.model.slug} year={sel.year} bikeLabel={label} groups={groups} whatsappNumber={settings.whatsappNumber} />
        )}
      </div>
    </>
  );
}
