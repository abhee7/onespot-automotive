import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MediaFrame } from "@/components/shared/media-frame";
import { cn } from "@/lib/utils";
import type { BikeBrandDTO, BikeModelDTO } from "@/types";
import { yearsLabel } from "./fit";

export const modelHref = (brandSlug: string, modelSlug: string) => `/shop-by-bike/${brandSlug}/${modelSlug}`;

/** "56 parts listed", counted across every model year. */
export const partsLabel = (n: number) => (n === 0 ? "No parts listed yet" : `${n} ${n === 1 ? "part" : "parts"} listed`);

const meta = (m: BikeModelDTO) => [m.segment, m.engineCc ? `${m.engineCc} cc` : null, yearsLabel(m.yearFrom, m.yearTo)].filter(Boolean).join(" · ");

/** Photo tile for one model. `lead` is the wide first tile of a manufacturer page. */
export function ModelCard({
  brand,
  model,
  lead = false,
  preload = false,
}: {
  brand: Pick<BikeBrandDTO, "name" | "slug">;
  model: BikeModelDTO;
  lead?: boolean;
  preload?: boolean;
}) {
  return (
    <article className="group relative h-full">
      {/* The photos are stock pictures, not always of the exact model, so they carry no description. */}
      <MediaFrame
        src={model.imageUrl}
        alt=""
        ratio="4/3"
        scrim="bottom"
        zoom
        preload={preload}
        sizes={lead ? "(min-width: 1440px) 890px, (min-width: 1024px) 64vw, 100vw" : "(min-width: 1440px) 440px, (min-width: 1024px) 31vw, (min-width: 640px) 48vw, 100vw"}
        maxWidth={lead ? 1600 : 900}
        className={cn("h-full w-full border border-line transition-colors group-hover:border-line-strong", lead && "lg:aspect-auto lg:min-h-[26rem]")}
      >
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 sm:p-6">
          <div className="min-w-0">
            <h3 className={lead ? "display text-3xl sm:text-4xl" : "type-h3"}>
              <Link
                href={modelHref(brand.slug, model.modelSlug)}
                className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand"
              >
                {model.model}
              </Link>
            </h3>
            <p className="type-small mt-1.5 text-white/85">{meta(model)}</p>
            <p className="type-small mt-0.5 tabular-nums text-white/85">{partsLabel(model.productCount)}</p>
          </div>
          <ArrowRight className="mb-1 size-5 shrink-0 transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand" aria-hidden="true" />
        </div>
      </MediaFrame>
    </article>
  );
}

/** One model as a line of the manufacturer index on /shop-by-bike. */
export function ModelRow({ brand, model }: { brand: Pick<BikeBrandDTO, "name" | "slug">; model: BikeModelDTO }) {
  const empty = model.productCount === 0;
  return (
    <Link
      href={modelHref(brand.slug, model.modelSlug)}
      className="group flex min-h-[4.75rem] items-center justify-between gap-5 border-b border-line py-3.5 transition-colors hover:border-brand"
    >
      <span className="min-w-0">
        <span className="type-h4 block transition-colors group-hover:text-brand">{model.model}</span>
        <span className="type-small block text-text-muted">{meta(model)}</span>
      </span>
      <span className="flex shrink-0 items-center gap-3 text-sm">
        <span className={cn("tabular-nums", empty && "text-text-muted")}>{empty ? "None listed yet" : `${model.productCount} ${model.productCount === 1 ? "part" : "parts"}`}</span>
        <ArrowRight className="size-4 text-text-muted transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-brand" aria-hidden="true" />
      </span>
    </Link>
  );
}
