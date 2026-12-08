import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { POWERTRONIC, customerFitmentView, customerMrp, customerPrice, type CustomerFitmentView } from "@/lib/powertronic/constants";
import { coversYear } from "@/lib/powertronic/years";
import { slugify } from "@/lib/format";
import { isAllowedImageUrl } from "@/validations/admin";
import type { ImageDTO } from "@/types";
import { publicImageWhere, publicProductWhere } from "./visibility";

// Storefront queries for Race Dynamics PowerTRONIC. Every record passes through the customer display rules in
// src/lib/powertronic/constants.ts. Admin notes, source details, reference MRP (unless confirmed) and
// unapproved prices never leave this file.

/** One fitment record as a customer may see it. Serialisable (safe to pass to Client Components). */
export type CustomerFitment = {
  id: string;
  modelName: string;
  variant: string | null;
  /** exactly as listed, e.g. "2016–2021 & 2023" or "Not specified" */
  yearLabel: string;
  years: number[];
  yearsSpecified: boolean;
  ecuVersion: string | null;
  view: CustomerFitmentView;
  /** approved Onespot price (INR) or null → "Price on request" */
  price: number | null;
  /** confirmed manufacturer MRP (INR) or null → not shown */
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

export const getPowertronicCatalog = cache(async (): Promise<PowertronicCatalog> => {
  const product = await db.product.findUnique({ where: { sku: POWERTRONIC.productSku }, select: { id: true, name: true } });
  if (!product) return { product: null, manufacturers: [], totalRecords: 0 };

  const rows = await db.performanceFitment.findMany({
    where: { productId: product.id, isActive: true },
    select: {
      id: true,
      modelName: true,
      variant: true,
      yearLabel: true,
      years: true,
      yearFrom: true,
      ecuVersion: true,
      referenceMrp: true,
      mrpConfirmedAt: true,
      onespotPrice: true,
      priceApproved: true,
      status: true,
      isActive: true,
      lastVerifiedAt: true,
      manufacturer: { select: { name: true, slug: true } },
      motorcycle: { select: { slug: true, isActive: true } },
    },
  });

  // manufacturer slug → model display name → records
  const byMaker = new Map<string, { name: string; slug: string; models: Map<string, { yearFrom: number | null; record: CustomerFitment }[]> }>();
  for (const r of rows) {
    const view = customerFitmentView(r);
    if (!view.visible) continue;
    const record: CustomerFitment = {
      id: r.id,
      modelName: r.modelName,
      variant: r.variant,
      yearLabel: r.yearLabel,
      years: [...r.years].sort((a, b) => a - b),
      yearsSpecified: r.years.length > 0,
      ecuVersion: r.ecuVersion,
      view,
      price: customerPrice(r),
      mrp: customerMrp(r),
      lastVerifiedAt: view.confirmed && r.lastVerifiedAt ? r.lastVerifiedAt.toISOString() : null,
      motorcycleSlug: r.motorcycle?.isActive ? r.motorcycle.slug : null,
    };
    const maker = byMaker.get(r.manufacturer.slug) ?? { name: r.manufacturer.name, slug: r.manufacturer.slug, models: new Map() };
    byMaker.set(r.manufacturer.slug, maker);
    const name = modelDisplayName(r.modelName, r.variant);
    const list = maker.models.get(name) ?? [];
    list.push({ yearFrom: r.yearFrom, record });
    maker.models.set(name, list);
  }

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
          const records = list
            .sort((a, b) => (a.yearFrom ?? Number.MAX_SAFE_INTEGER) - (b.yearFrom ?? Number.MAX_SAFE_INTEGER) || collator.compare(a.record.yearLabel, b.record.yearLabel))
            .map((x) => x.record);
          return { name, key, records };
        });
      return { name: m.name, slug: m.slug, models };
    });

  return {
    product,
    manufacturers,
    totalRecords: manufacturers.reduce((n, m) => n + m.models.reduce((k, x) => k + x.records.length, 0), 0),
  };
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
      select: { sku: true, name: true, slug: true, price: true, priceApproved: true, isActive: true },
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
        price: p && p.priceApproved && p.price > 0 ? p.price : null,
        href: p && isPublic.has(a.sku) ? `/products/${p.slug}` : null,
      },
    ];
  });
});
