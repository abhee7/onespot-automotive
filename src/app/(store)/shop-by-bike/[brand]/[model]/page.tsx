import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { modelHref } from "@/components/bike/model-card";
import { yearsLabel } from "@/components/bike/fit";
import { YearPicker } from "@/components/bike/year-picker";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { Chip } from "@/components/shared/chip";
import { MediaFrame } from "@/components/shared/media-frame";
import { countProductsForBike, getBikeBrands } from "@/services/catalog";

export const dynamic = "force-dynamic";

async function find(brandSlug: string, modelSlug: string) {
  const brand = (await getBikeBrands()).find((b) => b.slug === brandSlug);
  const model = brand?.models.find((m) => m.modelSlug === modelSlug);
  return brand && model ? { brand, model } : null;
}

export async function generateMetadata({ params }: PageProps<"/shop-by-bike/[brand]/[model]">): Promise<Metadata> {
  const { brand, model } = await params;
  const hit = await find(brand, model);
  if (!hit) return { title: "Bike not found" };
  const name = `${hit.brand.name} ${hit.model.model}`;
  return {
    title: `${name} accessories by year`,
    description: `Choose the model year of your ${name} to see the accessories listed for it. Confirm fitment with Onespot before purchase.`,
  };
}

export default async function BikeModelPage({ params }: PageProps<"/shop-by-bike/[brand]/[model]">) {
  const { brand: brandSlug, model: modelSlug } = await params;
  const hit = await find(brandSlug, modelSlug);
  if (!hit) notFound();
  const { brand, model } = hit;
  const years = await Promise.all(model.years.map(async (year) => ({ year, count: await countProductsForBike(model.slug, year) })));
  const others = brand.models.filter((m) => m.slug !== model.slug);
  const facts = [
    ["Manufacturer", brand.name],
    ["Segment", model.segment],
    ["Engine", model.engineCc ? `${model.engineCc} cc` : null],
    ["Model years", yearsLabel(model.yearFrom, model.yearTo)],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <>
      <section aria-labelledby="model-title" className="border-b border-line bg-ink-2">
        <div className="container-x grid gap-x-16 gap-y-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_30rem] lg:items-end">
          <div>
            <Breadcrumbs
              className="mb-8"
              items={[{ label: "Shop by bike", href: "/shop-by-bike" }, { label: brand.name, href: `/shop-by-bike/${brand.slug}` }, { label: model.model }]}
            />
            <p className="eyebrow mb-4">{brand.name}</p>
            <h1 id="model-title" className="display type-h1">
              {model.model}
            </h1>
            <p className="type-lead mt-5 max-w-xl text-text-muted">Which year is yours? Parts often change between model years, so pick the one on your papers.</p>
            <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-12">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="type-label text-text-muted">{label}</dt>
                  <dd className="mt-1 font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {model.imageUrl && (
            <figure className="hidden lg:block">
              <MediaFrame src={model.imageUrl} alt="" ratio="3/2" sizes="480px" maxWidth={960} />
              <figcaption className="mt-2.5 text-[0.8125rem] text-text-muted">Photo is illustrative and may not show the exact model.</figcaption>
            </figure>
          )}
        </div>
      </section>

      <section aria-labelledby="years-title" className="container-x section-y-sm">
        <h2 id="years-title" className="type-h3">
          Choose the model year
        </h2>
        <p className="type-small mb-6 mt-2 text-text-muted">Your choice is saved to My Garage on this device.</p>
        <YearPicker
          bike={{
            motorcycleSlug: model.slug,
            brandName: brand.name,
            brandSlug: brand.slug,
            model: model.model,
            modelSlug: model.modelSlug,
            imageUrl: model.imageUrl,
          }}
          years={years}
        />
      </section>

      {others.length > 0 && (
        <nav aria-label={`Other ${brand.name} models`} className="border-t border-line bg-ink-2">
          <div className="container-x py-10 sm:py-14">
            <h2 className="type-h4">Other {brand.name} models</h2>
            <ul className="mt-5 flex flex-wrap gap-2">
              {others.map((m) => (
                <li key={m.slug}>
                  <Chip href={modelHref(brand.slug, m.modelSlug)}>{m.model}</Chip>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </>
  );
}
