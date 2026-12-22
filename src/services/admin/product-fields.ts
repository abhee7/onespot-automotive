// What a save of the product form changes, and who may change it. Pure, so the rule is tested without a database.
import { can, type Permission } from "@/lib/auth/permissions";
import type { ProductInput } from "@/validations/admin";

export type StoredProduct = {
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  brandId: string | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  lowStockThreshold: number;
  shortDescription: string;
  description: string;
  specs: unknown;
  features: string[];
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  hasVariants: boolean;
  /** in display order */
  images: { id: string; alt: string }[];
  compatibility: { motorcycleId: string; yearFrom: number | null; yearTo: number | null; notes: string | null }[];
};

const FIELDS = {
  name: { label: "name", needs: "products.content" },
  shortDescription: { label: "short description", needs: "products.content" },
  description: { label: "description", needs: "products.content" },
  specs: { label: "specifications", needs: "products.content" },
  features: { label: "features", needs: "products.content" },
  tags: { label: "tags", needs: "products.content" },
  images: { label: "images", needs: "products.content" },
  slug: { label: "slug", needs: "products.edit" },
  sku: { label: "SKU", needs: "products.edit" },
  categoryId: { label: "category", needs: "products.edit" },
  brandId: { label: "brand", needs: "products.edit" },
  lowStockThreshold: { label: "low-stock threshold", needs: "products.edit" },
  isFeatured: { label: "featured switch", needs: "products.edit" },
  compatibility: { label: "motorcycle fitment", needs: "products.edit" },
  price: { label: "price", needs: "products.price" },
  compareAtPrice: { label: "MRP", needs: "products.price" },
  stock: { label: "stock", needs: "inventory.edit" },
  isActive: { label: "visibility", needs: "products.publish" },
} as const satisfies Record<string, { label: string; needs: Permission }>;
export type ProductField = keyof typeof FIELDS;

/** On a PowerTRONIC or FuelX listing everything else follows its motorcycle record and needs an approver. */
const LISTING_OPEN: readonly ProductField[] = ["stock", "lowStockThreshold", "isFeatured", "price", "compareAtPrice"];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const specRows = (v: unknown) =>
  (Array.isArray(v) ? v : []).flatMap((s: { label?: unknown; value?: unknown } | null) => (typeof s?.label === "string" && typeof s.value === "string" ? [[s.label.trim(), s.value.trim()]] : []));

const fitmentRows = (rows: { motorcycleId: string; yearFrom: number | null; yearTo: number | null; notes: string | null }[]) =>
  rows.map((c) => [c.motorcycleId, c.yearFrom, c.yearTo, c.notes?.trim() || null].join("|")).sort();

/**
 * Fields of the form that differ from what is stored. Stock counts as changed only when the person edited it
 * (`openedStock` is what the form was loaded with): a sale while the form was open is not their change. For a product with
 * variants the form's stock is never written.
 */
export function changedProductFields(stored: StoredProduct, d: ProductInput, openedStock: number): ProductField[] {
  const differs: Record<ProductField, boolean> = {
    name: stored.name !== d.name,
    slug: stored.slug !== d.slug,
    sku: stored.sku !== d.sku,
    categoryId: stored.categoryId !== d.categoryId,
    brandId: (stored.brandId ?? "") !== d.brandId,
    shortDescription: stored.shortDescription !== d.shortDescription,
    description: stored.description !== d.description,
    specs: !same(specRows(stored.specs), specRows(d.specs)),
    features: !same(stored.features, d.features),
    tags: !same(stored.tags, d.tags),
    images: !same(stored.images.map((i) => [i.id, i.alt]), d.images.map((i) => [i.id ?? null, i.alt])),
    compatibility: !same(fitmentRows(stored.compatibility), fitmentRows(d.compatibility)),
    lowStockThreshold: stored.lowStockThreshold !== d.lowStockThreshold,
    isFeatured: stored.isFeatured !== d.isFeatured,
    isActive: stored.isActive !== d.isActive,
    price: stored.price !== d.price,
    compareAtPrice: stored.compareAtPrice !== d.compareAtPrice,
    stock: !stored.hasVariants && d.stock !== openedStock && d.stock !== stored.stock,
  };
  return (Object.keys(differs) as ProductField[]).filter((f) => differs[f]);
}

/** Why this role may not make these changes, or null when it may. */
export function productFieldRefusal(role: string, fields: readonly ProductField[], isEcuListing: boolean): string | null {
  const list = (fs: readonly ProductField[]) => fs.map((f) => FIELDS[f].label).join(", ");
  const blocked = fields.filter((f) => !can(role, FIELDS[f].needs));
  if (blocked.length) {
    return `Nothing was saved. Your account cannot change: ${list(blocked)}. If you did not change it, someone else did while this form was open: reload the page and try again.`;
  }
  const locked = isEcuListing && !can(role, "catalogue.approve") ? fields.filter((f) => !LISTING_OPEN.includes(f)) : [];
  return locked.length ? `Nothing was saved. Only an admin can change this on a PowerTRONIC or FuelX listing: ${list(locked)}.` : null;
}
