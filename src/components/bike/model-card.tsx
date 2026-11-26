import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { imageUrl } from "@/lib/format";
import type { BikeBrandDTO, BikeModelDTO } from "@/types";
import { yearsLabel } from "./fit";

export function ModelCard({ brand, model }: { brand: Pick<BikeBrandDTO, "name" | "slug">; model: BikeModelDTO }) {
  const href = `/shop-by-bike/${brand.slug}/${model.modelSlug}/${model.years[0]}`;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-md border border-line bg-surface transition-colors hover:border-white/40">
      <div className="relative aspect-[16/10] overflow-hidden bg-ink">
        {model.imageUrl ? (
          <Image
            src={imageUrl(model.imageUrl, 800)}
            alt=""
            fill
            sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 100vw"
            className="object-cover opacity-85 transition duration-700 ease-out group-hover:scale-[1.04] group-hover:opacity-100"
          />
        ) : null}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-5">
        <p className="font-heading text-[11px] font-medium uppercase tracking-[0.18em] text-brand">
          {brand.name}
          {model.segment && <span className="text-text-muted"> · {model.segment}</span>}
        </p>
        <h3 className="font-heading text-lg font-bold uppercase leading-tight tracking-tight">
          <Link href={href} className="after:absolute after:inset-0 after:content-['']">
            {model.model}
          </Link>
        </h3>
        <p className="text-xs text-text-muted">
          {model.engineCc ? `${model.engineCc} cc · ` : ""}
          <span className="tabular-nums">{yearsLabel(model.yearFrom, model.yearTo)}</span>
        </p>
        <div className="mt-auto flex items-center justify-between border-t border-line pt-4 text-xs">
          <span className="tabular-nums text-text-muted">
            {model.productCount} {model.productCount === 1 ? "accessory" : "accessories"}
          </span>
          <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden="true" />
        </div>
      </div>
    </article>
  );
}
