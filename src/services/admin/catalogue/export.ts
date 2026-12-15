// Catalogue exports (staged rows, or imported products with source-vs-Onespot pricing). No customer data, no secrets.
import type { CatalogueImportStatus } from "../../../generated/prisma/enums";
import { toCsv } from "./csv";
import { SOURCE_KEY, type Db } from "./types";

export type ExportFile = { filename: string; contentType: string; body: string };

const STAGED_COLUMNS = [
  "sourceProductId", "handle", "title", "vendor", "productType", "status", "reviewFlags", "variantCount", "imageCount",
  "sourcePriceMin", "sourcePriceMax", "sourceUrl", "duplicateOfId", "productId", "importedAt", "extractedAt",
];

const PRODUCT_COLUMNS = [
  "id", "name", "slug", "sku", "status", "category", "brand", "variantCount", "sourcePrice", "onespotPrice", "onespotCompareAtPrice",
  "priceApproved", "uploadedImages", "totalImages", "fitmentRows", "fitmentVerified", "sourceUrl", "publishedAt",
];

const stamp = () => new Date().toISOString().slice(0, 10);
/** the default source keeps the file names it always had */
const sourcePart = (key: string) => (key === SOURCE_KEY ? "" : `-${key}`);

export async function exportStaged(db: Db, o: { format: "csv" | "json"; status?: CatalogueImportStatus; sourceKey?: string }): Promise<ExportFile> {
  const key = o.sourceKey ?? SOURCE_KEY;
  const rows = await db.sourceProduct.findMany({
    where: { source: { key }, ...(o.status ? { status: o.status } : {}) },
    orderBy: { title: "asc" },
    select: {
      sourceProductId: true, handle: true, title: true, vendor: true, productType: true, status: true, reviewFlags: true, variantCount: true, imageCount: true,
      sourcePriceMin: true, sourcePriceMax: true, sourceUrl: true, duplicateOfId: true, productId: true, importedAt: true, extractedAt: true,
      ...(o.format === "json" ? { data: true, conflict: true } : {}),
    },
  });
  const base = `catalogue-staged${sourcePart(key)}${o.status ? `-${o.status.toLowerCase()}` : ""}-${stamp()}`;
  if (o.format === "json") return { filename: `${base}.json`, contentType: "application/json; charset=utf-8", body: JSON.stringify(rows, null, 2) };
  const flat = rows.map((r) => ({ ...r, importedAt: r.importedAt?.toISOString() ?? "", extractedAt: r.extractedAt.toISOString() }));
  return { filename: `${base}.csv`, contentType: "text/csv; charset=utf-8", body: toCsv(STAGED_COLUMNS, flat) };
}

export async function exportProducts(db: Db, o: { format: "csv" | "json"; sourceKey?: string }): Promise<ExportFile> {
  const key = o.sourceKey ?? SOURCE_KEY;
  const products = await db.product.findMany({
    where: { sourceRecord: { is: { source: { key } } } },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, slug: true, sku: true, status: true, price: true, compareAtPrice: true, priceApproved: true, sourcePrice: true, sourceCompareAtPrice: true,
      sourceUrl: true, publishedAt: true,
      category: { select: { name: true } },
      brand: { select: { name: true } },
      variants: { orderBy: { position: "asc" }, select: { title: true, sku: true, price: true, compareAtPrice: true, sourcePrice: true, sourceCompareAtPrice: true, isActive: true } },
      images: { select: { permission: true } },
      compatibility: { select: { verified: true } },
    },
  });
  const base = `catalogue-products${sourcePart(key)}-${stamp()}`;
  if (o.format === "json") {
    return { filename: `${base}.json`, contentType: "application/json; charset=utf-8", body: JSON.stringify(products, null, 2) };
  }
  const rows = products.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    status: p.status,
    category: p.category.name,
    brand: p.brand?.name ?? "",
    variantCount: p.variants.length,
    sourcePrice: p.sourcePrice,
    onespotPrice: p.price,
    onespotCompareAtPrice: p.compareAtPrice,
    priceApproved: p.priceApproved,
    uploadedImages: p.images.filter((i) => i.permission === "UPLOADED").length,
    totalImages: p.images.length,
    fitmentRows: p.compatibility.length,
    fitmentVerified: p.compatibility.filter((c) => c.verified).length,
    sourceUrl: p.sourceUrl,
    publishedAt: p.publishedAt?.toISOString() ?? "",
  }));
  return { filename: `${base}.csv`, contentType: "text/csv; charset=utf-8", body: toCsv(PRODUCT_COLUMNS, rows) };
}
