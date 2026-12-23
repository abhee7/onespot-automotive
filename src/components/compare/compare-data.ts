import "server-only";
import { fitmentYearsLabel } from "@/components/bike/fit";
import { FITMENT_UNVERIFIED, FITMENT_VERIFIED, NO_FITMENT } from "@/components/product-detail/fitment-wording";
import { COMPAT_LABEL } from "@/lib/ecu/compat";
import { generationLabel, generationNeutralSpecs, MRP_LABEL } from "@/lib/powertronic/constants";
import { getProductBySlug } from "@/services/catalog";
import { getFuelxListingDetail } from "@/services/fuelx";
import { getPowertronicListingDetail } from "@/services/powertronic";
import type { ImageDTO, ProductDetailDTO } from "@/types";

export type CompareFit = { label: string; status: string; verified: boolean };

export type CompareProduct = {
  product: ProductDetailDTO;
  image: ImageDTO | null;
  /** Several options: the price is the lowest of them. */
  fromPrice: boolean;
  /** Original price, only when it is higher than the price. The label says whose list it comes from. */
  mrp: { amount: number; label: string | null } | null;
  /** Only for PowerTRONIC listings; reads "To be confirmed" unless V3 or V4 is verified. */
  generation: string | null;
  fits: CompareFit[];
  /** Shown instead of `fits` when the product has no motorcycle list. */
  fitNote: string | null;
  specs: { label: string; value: string }[];
};

/**
 * One column of the comparison, or null when the product is not public (hidden, removed, never existed). Goes through
 * the same services and wording as the product pages, so a listing cannot look better verified here than there.
 */
export async function getCompareProduct(slug: string): Promise<CompareProduct | null> {
  const product = await getProductBySlug(slug);
  if (!product) return null;
  const [powertronic, fuelx] = await Promise.all([getPowertronicListingDetail(product.id), getFuelxListingDetail(product.id)]);

  const higher = product.compareAtPrice !== null && product.compareAtPrice > product.price ? { amount: product.compareAtPrice, label: null } : null;
  const base = {
    product,
    image: product.images[0] ?? null,
    fromPrice: product.variantCount > 1,
    mrp: higher,
    generation: null,
    fitNote: null,
    specs: product.specs,
  };

  if (powertronic) {
    const { record: r, manufacturer, model } = powertronic;
    return {
      ...base,
      image: powertronic.gallery[0] ?? null,
      mrp: r.mrp ? { amount: r.mrp, label: MRP_LABEL } : null,
      generation: generationLabel(r.generation),
      fits: [
        {
          label: `${manufacturer.name} ${model.name} (${r.yearsSpecified ? r.yearLabel : "model years not specified"})`,
          status: r.view.label,
          verified: r.view.confirmed,
        },
      ],
      // the listed MRP has its own row
      specs: generationNeutralSpecs(product.specs).filter((s) => s.label !== MRP_LABEL),
    };
  }

  if (fuelx) {
    const e = fuelx.entry;
    return {
      ...base,
      fits: [
        {
          label: `${e.maker.name} ${e.model}${e.configuration ? `, ${e.configuration}` : ""} (${e.yearLabel})`,
          status: COMPAT_LABEL[e.state],
          verified: e.state === "verified",
        },
      ],
    };
  }

  return {
    ...base,
    fits: product.fitment.map((f) => ({
      label: `${f.brandName} ${f.model} (${fitmentYearsLabel(f)})`,
      status: f.verified ? FITMENT_VERIFIED : FITMENT_UNVERIFIED,
      verified: f.verified,
    })),
    fitNote: product.fitment.length === 0 ? NO_FITMENT : null,
  };
}

/** Specification labels of all products in order of first appearance. Rows line up only when the label is identical. */
export function specLabels(columns: CompareProduct[]): string[] {
  return [...new Set(columns.flatMap((c) => c.specs.map((s) => s.label)))];
}
