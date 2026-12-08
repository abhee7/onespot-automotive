import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import {
  POWERTRONIC,
  customerFitmentView,
  customerGeneration,
  customerMrp,
  customerPrice,
  isListingPublic,
  selectListingGallery,
  type CustomerFitmentView,
  type EcuGeneration,
} from "@/lib/powertronic/constants";
import { coversYear } from "@/lib/powertronic/years";
import { slugify } from "@/lib/format";
import { isAllowedImageUrl } from "@/validations/admin";
import type { ImageDTO } from "@/types";
import { publicImageWhere, publicProductWhere } from "./visibility";

// Storefront queries for Race Dynamics PowerTRONIC. Every record passes through the customer display rules in
// src/lib/powertronic/constants.ts. Admin notes, generation notes, source/PDF details, official-site prices and
// unapproved or unpublished listing prices never leave this file.

/** The motorcycle-specific listing product as a customer may see it. */
export type CustomerListing = {
  /** listing product name, e.g. "PowerTRONIC ECU for KTM Duke 390 (2017–2019)" */
  name: string;
  /** product page — only when the listing is public (PUBLISHED, active, approved price); otherwise enquire */
  href: string | null;
  /** approved Onespot price (INR) of a public listing, or null → "Price on request" */
  price: number | null;
  /** card photo: first image by the gallery rule (own UPLOADED → family of the VERIFIED generation → none) */
  image: ImageDTO | null;
};

/** One fitment record as a customer may see it. Serialisable (safe to pass to Client Components). */
export type CustomerFitment = {
  id: string;
  modelName: string;
  variant: string | null;
  /** exactly as listed, e.g. "2016–2021 & 2023" or "Not specified" */
  yearLabel: string;
  years: number[];
  yearsSpecified: boolean;
  view: CustomerFitmentView;
  /** verified ECU generation only; null → "To be confirmed" */
  generation: EcuGeneration | null;
  listing: CustomerListing;
  /** = listing.price (approved Onespot price of a public listing) or null → "Price on request" */
  price: number | null;
  /** PDF reference MRP, null when absent or when it differs from the official site */
  mrp: number | null;
  /** ISO date; only for officially verified records */
  lastVerifiedAt: string | null;
  motorcycleSlug: string | null;
};

export type PowertronicModel = {
  /** display name: exact model name, plus the variant when one is listed */
  name: string;
  /** URL key, unique within the manufacturer */
  key: string;
  records: CustomerFitment[];
};

export type PowertronicManufacturer = { name: string; slug: string; models: PowertronicModel[] };

export type PowertronicCatalog = {
  product: { id: string; name: string } | null;
  manufacturers: PowertronicManufacturer[];
  totalRecords: number;
};

export type PowertronicAccessory = {
  sku: string;
  name: string;
  /** approved Onespot price, or null → "Price on request" */
  price: number | null;
  /** product page, only when the product is publicly listed */
  href: string | null;
};

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const modelDisplayName = (modelName: string, variant: string | null) =>
  variant && variant.trim() ? `${modelName} (${variant.trim()})` : modelName;

/** Name used when a fitment has no listing product yet (mirrors the listing naming). */
const fallbackListingName = (maker: string, model: string, yearLabel: string, yearsSpecified: boolean) =>
  `${POWERTRONIC.productName} for ${maker} ${model}${yearsSpecified ? ` (${yearLabel})` : ""}`;

type CatalogData = PowertronicCatalog & {
  /** listing product id → where its record sits in the catalog (server-side only; not passed to clients) */
  listingIndex: Map<string, { make: string; model: string; recordId: string }>;
};

const loadCatalog = cache(async (): Promise<CatalogData> => {
  const product = await db.product.findUnique({ where: { sku: POWERTRONIC.productSku }, select: { id: true, name: true } });
  if (!product) return { product: null, manufacturers: [], totalRecords: 0, listingIndex: new Map() };

  const rows = await db.performanceFitment.findMany({
    where: { productId: product.id, isActive: true },
    select: {
      id: true,
      modelName: true,
      variant: true,
      yearLabel: true,
      years: true,
      yearFrom: true,
      referenceMrp: true,
      mrpVerification: true,
      generationStatus: true,
      status: true,
      isActive: true,
      lastVerifiedAt: true,
      manufacturer: { select: { name: true, slug: true } },
      motorcycle: { select: { slug: true, isActive: true } },
      listingProduct: { select: { id: true, name: true, slug: true, status: true, isActive: true, priceApproved: true, price: true } },
    },
  });

  // Card photos — fetched once per request: the listings' own UPLOADED images, and the family product's UPLOADED
  // V3/V4 images. Each card then follows the product-page gallery rule (selectListingGallery) and uses the first image.
  const listingIds = rows.flatMap((r) => (r.listingProduct ? [r.listingProduct.id] : []));
  const imageSelect = { url: true, alt: true, permission: true, ecuGeneration: true, productId: true } as const;
  const imageOrder = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }, { id: "asc" as const }];
  const [ownImages, familyImages] = await Promise.all([
    listingIds.length
      ? db.productImage.findMany({ where: { ...publicImageWhere, productId: { in: listingIds } }, orderBy: imageOrder, select: imageSelect })
      : Promise.resolve([]),
    db.productImage.findMany({
      where: { ...publicImageWhere, productId: product.id, ecuGeneration: { in: ["V3", "V4"] } },
      orderBy: imageOrder,
      select: imageSelect,
    }),
  ]);
  const ownByListing = new Map<string, typeof ownImages>();
  for (const img of ownImages) ownByListing.set(img.productId, [...(ownByListing.get(img.productId) ?? []), img]);
  const cardImage = (listingId: string | null, generation: EcuGeneration | null, name: string): ImageDTO | null => {
    const first = selectListingGallery({
      own: (listingId && ownByListing.get(listingId)) || [],
      family: familyImages,
      generation,
      isAllowedUrl: isAllowedImageUrl,
    }).images[0];
    return first ? { url: first.url, alt: first.alt || name } : null;
  };

  // manufacturer slug → model display name → records
  type Entry = { yearFrom: number | null; record: CustomerFitment; listingProductId: string | null };
  const byMaker = new Map<string, { name: string; slug: string; models: Map<string, Entry[]> }>();
  for (const r of rows) {
    const view = customerFitmentView(r);
    if (!view.visible) continue;
    const modelName = modelDisplayName(r.modelName, r.variant);
    const yearsSpecified = r.years.length > 0;
    const lp = r.listingProduct;
    const price = customerPrice(lp);
    const generation = customerGeneration(r.generationStatus);
    const name = lp?.name ?? fallbackListingName(r.manufacturer.name, modelName, r.yearLabel, yearsSpecified);
    const record: CustomerFitment = {
      id: r.id,
      modelName: r.modelName,
      variant: r.variant,
      yearLabel: r.yearLabel,
      years: [...r.years].sort((a, b) => a - b),
      yearsSpecified,
      view,
      generation,
      listing: {
        name,
        href: lp && isListingPublic(lp) ? `/products/${lp.slug}` : null,
        price,
        image: cardImage(lp?.id ?? null, generation, name),
      },
      price,
      mrp: customerMrp(r),
      lastVerifiedAt: view.confirmed && r.lastVerifiedAt ? r.lastVerifiedAt.toISOString() : null,
      motorcycleSlug: r.motorcycle?.isActive ? r.motorcycle.slug : null,
    };
    const maker = byMaker.get(r.manufacturer.slug) ?? { name: r.manufacturer.name, slug: r.manufacturer.slug, models: new Map() };
    byMaker.set(r.manufacturer.slug, maker);
    const list = maker.models.get(modelName) ?? [];
    list.push({ yearFrom: r.yearFrom, record, listingProductId: lp?.id ?? null });
    maker.models.set(modelName, list);
  }

  const listingIndex: CatalogData["listingIndex"] = new Map();
  const manufacturers: PowertronicManufacturer[] = [...byMaker.values()]
    .sort((a, b) => collator.compare(a.name, b.name))
    .map((m) => {
      const used = new Set<string>();
      const models = [...m.models.entries()]
        .sort(([a], [b]) => collator.compare(a, b))
        .map(([name, list]) => {
          const base = slugify(name) || "model";
          let key = base;
          for (let i = 2; used.has(key); i++) key = `${base}-${i}`;
          used.add(key);
          const sorted = list.sort(
            (a, b) => (a.yearFrom ?? Number.MAX_SAFE_INTEGER) - (b.yearFrom ?? Number.MAX_SAFE_INTEGER) || collator.compare(a.record.yearLabel, b.record.yearLabel),
          );
          for (const e of sorted) if (e.listingProductId) listingIndex.set(e.listingProductId, { make: m.slug, model: key, recordId: e.record.id });
          return { name, key, records: sorted.map((x) => x.record) };
        });
      return { name: m.name, slug: m.slug, models };
    });

  return {
    product,
    manufacturers,
    totalRecords: manufacturers.reduce((n, m) => n + m.models.reduce((k, x) => k + x.records.length, 0), 0),
    listingIndex,
  };
});

/** Every customer-visible PowerTRONIC record, grouped by manufacturer and model. */
export const getPowertronicCatalog = cache(async (): Promise<PowertronicCatalog> => {
  const { product, manufacturers, totalRecords } = await loadCatalog();
  return { product, manufacturers, totalRecords };
});

export type MotorcyclePowertronicMatch = {
  manufacturer: { name: string; slug: string };
  model: { name: string; key: string };
  /** records that explicitly cover the requested year */
  covering: CustomerFitment[];
  /** records for this motorcycle with no specified years (shown as "year not listed") */
  unspecified: CustomerFitment[];
};

/**
 * PowerTRONIC records linked to a Shop by Bike motorcycle (Motorcycle.slug). Returns one entry per listed model
 * that has a record covering `year` or a record without specified years; empty when there is nothing to show.
 */
export const getFitmentsForMotorcycle = cache(async (motorcycleSlug: string, year: number): Promise<MotorcyclePowertronicMatch[]> => {
  const catalog = await getPowertronicCatalog();
  const out: MotorcyclePowertronicMatch[] = [];
  for (const m of catalog.manufacturers) {
    for (const model of m.models) {
      const linked = model.records.filter((r) => r.motorcycleSlug === motorcycleSlug);
      if (!linked.length) continue;
      const covering = linked.filter((r) => coversYear(r.years, year));
      const unspecified = linked.filter((r) => !r.yearsSpecified);
      if (covering.length || unspecified.length) {
        out.push({ manufacturer: { name: m.name, slug: m.slug }, model: { name: model.name, key: model.key }, covering, unspecified });
      }
    }
  }
  return out;
});

/** A PowerTRONIC listing product page's customer-safe context. */
export type PowertronicListingDetail = {
  manufacturer: { name: string; slug: string };
  model: { name: string; key: string };
  record: CustomerFitment;
  /** own UPLOADED images, else family images of the verified generation, else [] */
  gallery: ImageDTO[];
  gallerySource: "own" | "family" | "none";
};

/**
 * Context for /products/[slug] when the product is a PowerTRONIC listing (has a `powertronicListing` fitment that
 * is customer-visible). Returns null for every other product. The caller must already have checked that the
 * product itself is public (getProductBySlug does).
 */
export const getPowertronicListingDetail = cache(async (productId: string): Promise<PowertronicListingDetail | null> => {
  const catalog = await loadCatalog();
  const at = catalog.listingIndex.get(productId);
  if (!at) return null;
  const maker = catalog.manufacturers.find((m) => m.slug === at.make);
  const model = maker?.models.find((m) => m.key === at.model);
  const record = model?.records.find((r) => r.id === at.recordId);
  if (!maker || !model || !record) return null;

  const imageSelect = { url: true, alt: true, permission: true, ecuGeneration: true } as const;
  const order = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }, { id: "asc" as const }];
  const [own, family] = await Promise.all([
    db.productImage.findMany({ where: { ...publicImageWhere, productId }, orderBy: order, select: imageSelect }),
    record.generation
      ? db.productImage.findMany({
          where: { ...publicImageWhere, ecuGeneration: record.generation, product: { sku: POWERTRONIC.productSku } },
          orderBy: order,
          select: imageSelect,
        })
      : Promise.resolve([]),
  ]);
  const picked = selectListingGallery({ own, family, generation: record.generation, isAllowedUrl: isAllowedImageUrl });

  return {
    manufacturer: { name: maker.name, slug: maker.slug },
    model: { name: model.name, key: model.key },
    record,
    gallery: picked.images.map((i) => ({ url: i.url, alt: i.alt || record.listing.name })),
    gallerySource: picked.source,
  };
});

/** Publishable images per Race Dynamics SKU (ECU first, then the accessories), each list in `sortOrder`. */
export type PowertronicImages = Record<string, ImageDTO[]>;

/**
 * Onespot-hosted (UPLOADED) images of the PowerTRONIC ECU and its accessories, grouped by SKU. Deliberately
 * independent of the products' publish state: /powertronic is a product-information page. Every SKU key is
 * present; a SKU without publishable images maps to []. Only `publicImageWhere` rows on an allowed image host
 * are returned, so a mis-flagged third-party URL can never reach the storefront.
 */
export const getPowertronicImages = cache(async (): Promise<PowertronicImages> => {
  const skus = [POWERTRONIC.productSku, ...POWERTRONIC.accessories.map((a) => a.sku)];
  const rows = await db.productImage.findMany({
    where: { ...publicImageWhere, product: { sku: { in: skus } } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { url: true, alt: true, product: { select: { sku: true } } },
  });
  const out: PowertronicImages = Object.fromEntries(skus.map((s) => [s, [] as ImageDTO[]]));
  for (const r of rows) {
    if (!isAllowedImageUrl(r.url)) continue;
    out[r.product.sku]?.push({ url: r.url, alt: r.alt });
  }
  return out;
});

/** Map Switch / Quickshifter. Names fall back to the constants when the products are not in the database yet. */
export const getPowertronicAccessories = cache(async (): Promise<PowertronicAccessory[]> => {
  const skus = POWERTRONIC.accessories.map((a) => a.sku);
  const [rows, publicRows] = await Promise.all([
    db.product.findMany({
      where: { sku: { in: skus } },
      select: { sku: true, name: true, slug: true, price: true, priceApproved: true, isActive: true, status: true },
    }),
    db.product.findMany({ where: { ...publicProductWhere, sku: { in: skus } }, select: { sku: true } }),
  ]);
  const bySku = new Map(rows.map((r) => [r.sku, r]));
  const isPublic = new Set(publicRows.map((r) => r.sku));
  return POWERTRONIC.accessories.flatMap((a) => {
    const p = bySku.get(a.sku);
    if (p && !p.isActive) return [];
    return [
      {
        sku: a.sku,
        name: p?.name ?? a.name,
        // same rule as the listings: PUBLISHED + active + approved price above ₹0
        price: customerPrice(p),
        href: p && isPublic.has(a.sku) ? `/products/${p.slug}` : null,
      },
    ];
  });
});
