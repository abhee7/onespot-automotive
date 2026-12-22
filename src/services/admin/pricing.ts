// Onespot pricing + publish checklist. No "server-only": pure parts are unit-tested, DB parts take a client.
// Import path for other agents: "@/services/admin/pricing".
import type { Prisma, PrismaClient } from "../../generated/prisma/client";

type Tx = PrismaClient | Prisma.TransactionClient;

export type PriceSnapshot = {
  price?: number | null;
  compareAtPrice?: number | null;
  purchaseCost?: number | null;
  priceApproved?: boolean | null;
};

const FIELDS = ["price", "compareAtPrice", "purchaseCost", "priceApproved"] as const;

/** Writes one PriceChangeLog row per field that differs between `before` and `after`. Returns the number written. */
export async function logPriceChanges(
  tx: Tx,
  o: { productId: string; variantId?: string | null; before: PriceSnapshot; after: PriceSnapshot; userId?: string | null; note?: string | null },
): Promise<number> {
  const rows: Prisma.PriceChangeLogUncheckedCreateInput[] = [];
  for (const f of FIELDS) {
    if (!(f in o.after)) continue;
    const a = o.before[f] ?? null;
    const b = o.after[f] ?? null;
    if (a === b) continue;
    const num = (v: number | boolean | null) => (v === null ? null : typeof v === "boolean" ? (v ? 1 : 0) : v);
    rows.push({ field: f, oldValue: num(a), newValue: num(b), note: o.note ?? null, productId: o.productId, variantId: o.variantId ?? null, userId: o.userId ?? null });
  }
  if (rows.length) await tx.priceChangeLog.createMany({ data: rows });
  return rows.length;
}

// ── publish checklist (pure) ────────────────────────────────────────────────────────────────────
export type PublishCheckInput = {
  status: string;
  price: number;
  priceApproved: boolean;
  description: string;
  categoryId: string | null;
  variants: { isActive: boolean; price: number }[];
  images: { permission: string }[];
};

/**
 * Publishing gate. Missing items are human-readable.
 * Price rule: the storefront needs priceApproved && price > 0 (for products with variants the product price is the
 * lowest active variant price), and every ACTIVE variant must also have a price > 0.
 */
export function canPublish(p: PublishCheckInput): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (p.status === "ARCHIVED") missing.push("Product is archived");
  if (!p.priceApproved) missing.push("Onespot price is not approved");
  if (!(p.price > 0)) missing.push("Onespot price is not set");
  const active = p.variants.filter((v) => v.isActive);
  if (p.variants.length > 0) {
    if (active.length === 0) missing.push("No active variants");
    else if (active.some((v) => !(v.price > 0))) missing.push("Every active variant needs a Onespot price");
  }
  if (!p.images.some((i) => i.permission === "UPLOADED")) missing.push("At least one image uploaded to Onespot storage");
  if (!p.description.trim()) missing.push("Description is missing");
  if (!p.categoryId) missing.push("Category is not set");
  return { ok: missing.length === 0, missing };
}

// ── setting prices ──────────────────────────────────────────────────────────────────────────────
export type SetPriceInput = {
  price?: number;
  compareAtPrice?: number | null;
  purchaseCost?: number | null;
  gstRatePercent?: number | null;
  priceApproved?: boolean;
  variants?: { id: string; price: number; compareAtPrice?: number | null }[];
};

export type PriceResult = { ok: true; changes: number; approvalRemoved?: boolean } | { ok: false; error: string };

export type PriceOptions = {
  /** false for people who may set a price but not approve one: their change always needs a new approval. Default true (CLI). */
  canApprove?: boolean;
  /** Runs inside the transaction when something changed, so a log row is saved together with the price. */
  onChange?: (tx: Prisma.TransactionClient, c: { before: PriceSnapshot; after: PriceSnapshot; variants: number }) => Promise<void>;
};

/** Two people saving a price at once: the second waits here and then reads what the first one wrote. */
const lockProduct = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${id} FOR NO KEY UPDATE`;

const isMoney = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100_000_000;

/** Pure validation of a price input against the effective resulting price. */
export function validatePriceInput(input: SetPriceInput, currentPrice: number): string | null {
  const price = input.price ?? currentPrice;
  if (input.price !== undefined && !isMoney(input.price)) return "Price must be a whole number of rupees (0 or more).";
  if (input.compareAtPrice != null && !isMoney(input.compareAtPrice)) return "MRP must be a whole number of rupees.";
  if (input.compareAtPrice != null && !(input.compareAtPrice > price)) return "MRP must be greater than the selling price (or empty).";
  if (input.purchaseCost != null && !isMoney(input.purchaseCost)) return "Purchase cost must be a whole number of rupees.";
  if (input.gstRatePercent != null && !(Number.isInteger(input.gstRatePercent) && input.gstRatePercent >= 0 && input.gstRatePercent <= 100)) return "GST rate must be a whole number between 0 and 100.";
  for (const v of input.variants ?? []) {
    if (!isMoney(v.price)) return "Variant prices must be whole numbers of rupees.";
    if (v.compareAtPrice != null && !(isMoney(v.compareAtPrice) && v.compareAtPrice > v.price)) return "Variant MRP must be greater than its selling price (or empty).";
  }
  return null;
}

async function defaultClient(): Promise<PrismaClient> {
  return (await import("../../lib/db")).db as unknown as PrismaClient;
}

export async function setOnespotPrice(productId: string, input: SetPriceInput, userId?: string | null, client?: PrismaClient, opts: PriceOptions = {}): Promise<PriceResult> {
  const db = client ?? (await defaultClient());
  const canApprove = opts.canApprove ?? true;
  if (!canApprove && input.purchaseCost != null) return { ok: false, error: "Only an admin can change the purchase cost." };
  return db.$transaction(async (tx): Promise<PriceResult> => {
    await lockProduct(tx, productId);
    const p = await tx.product.findUnique({ where: { id: productId }, include: { variants: true } });
    if (!p) return { ok: false, error: "Product not found." };

    // resulting variant prices
    const vInputs = new Map((input.variants ?? []).map((v) => [v.id, v]));
    for (const id of vInputs.keys()) if (!p.variants.some((v) => v.id === id)) return { ok: false, error: "Variant does not belong to this product." };
    const resultingVariants = p.variants.map((v) => ({ ...v, price: vInputs.get(v.id)?.price ?? v.price }));
    const activeVariantPrices = resultingVariants.filter((v) => v.isActive && v.price > 0).map((v) => v.price);

    let price = input.price ?? p.price;
    if (input.variants && p.variants.length > 0 && input.price === undefined) {
      price = activeVariantPrices.length ? Math.min(...activeVariantPrices) : p.price; // product price mirrors the lowest variant
    }
    const err = validatePriceInput({ ...input, price }, price);
    if (err) return { ok: false, error: err };

    const differs = (v: { price: number; compareAtPrice: number | null }, i: { price?: number; compareAtPrice?: number | null }) =>
      (i.price !== undefined && i.price !== v.price) || (i.compareAtPrice !== undefined && i.compareAtPrice !== v.compareAtPrice);
    const gstChanged = input.gstRatePercent !== undefined && input.gstRatePercent !== p.gstRatePercent;
    // the GST rate changes what the customer pays, so for non-approvers it counts as a price change
    const priceChanged = differs(p, input) || p.variants.some((v) => differs(v, vInputs.get(v.id) ?? {})) || gstChanged;
    if (!canApprove && input.priceApproved !== undefined && input.priceApproved !== p.priceApproved && !(priceChanged && !input.priceApproved)) {
      return { ok: false, error: "Only an admin can approve a price or withdraw its approval." };
    }
    const approved = canApprove ? (input.priceApproved ?? p.priceApproved) : p.priceApproved && !priceChanged;
    if (approved && !(price > 0)) return { ok: false, error: "Cannot approve a price of 0." };
    if (approved && p.variants.length > 0 && resultingVariants.some((v) => v.isActive && !(v.price > 0))) {
      return { ok: false, error: "Every active variant needs a price before the price can be approved." };
    }

    const after: PriceSnapshot = {
      price,
      compareAtPrice: input.compareAtPrice !== undefined ? input.compareAtPrice : p.compareAtPrice,
      purchaseCost: canApprove && input.purchaseCost !== undefined ? input.purchaseCost : p.purchaseCost,
      priceApproved: approved,
    };
    let changes = await logPriceChanges(tx, { productId, before: p, after, userId });
    await tx.product.update({
      where: { id: productId },
      data: {
        price,
        compareAtPrice: after.compareAtPrice ?? null,
        purchaseCost: after.purchaseCost ?? null,
        priceApproved: approved,
        // onespotEditedAt is not set: it marks edited CONTENT, and no import ever writes the Onespot price
        ...(input.gstRatePercent !== undefined ? { gstRatePercent: input.gstRatePercent } : {}),
      },
    });
    for (const v of p.variants) {
      const vi = vInputs.get(v.id);
      if (!vi) continue;
      const vAfter: PriceSnapshot = { price: vi.price, compareAtPrice: vi.compareAtPrice !== undefined ? vi.compareAtPrice : v.compareAtPrice };
      changes += await logPriceChanges(tx, { productId, variantId: v.id, before: v, after: vAfter, userId });
      await tx.productVariant.update({ where: { id: v.id }, data: { price: vAfter.price ?? 0, compareAtPrice: vAfter.compareAtPrice ?? null } });
    }
    if (changes > 0 || gstChanged) await opts.onChange?.(tx as Prisma.TransactionClient, { before: p, after, variants: vInputs.size });
    return { ok: true, changes, approvalRemoved: p.priceApproved && !approved };
  });
}

// ── bulk: approve the source price as the Onespot price ─────────────────────────────────────────
export type SourcePriceProduct = {
  price: number;
  compareAtPrice: number | null;
  priceApproved: boolean;
  sourcePrice: number | null;
  sourceCompareAtPrice: number | null;
  variants: {
    id: string;
    title: string;
    isActive: boolean;
    price: number;
    compareAtPrice: number | null;
    sourcePrice: number | null;
    sourceCompareAtPrice: number | null;
  }[];
};

export type SourcePricePlan =
  | {
      ok: true;
      price: number;
      compareAtPrice: number | null;
      variants: { id: string; price: number; compareAtPrice: number | null }[];
    }
  | { ok: false; reason: string };

/** MRP is kept only when the source's compare-at price is genuinely higher than the selling price. */
const mrp = (price: number, compareAt: number | null) => (compareAt !== null && compareAt > price ? compareAt : null);

/**
 * Pure plan for "approve source price": Onespot price := the source's published price (per variant), MRP := source
 * compare-at when higher. Conservative: never overwrites a price an admin set themselves (any existing price > 0 that
 * differs from the source), skips already-approved products, and refuses partial pricing (every ACTIVE variant needs a
 * source price) so an approved product is always publishable price-wise.
 */
export function planSourcePriceApproval(p: SourcePriceProduct): SourcePricePlan {
  if (p.priceApproved) return { ok: false, reason: "Price already approved" };

  if (p.variants.length === 0) {
    if (!(p.sourcePrice && p.sourcePrice > 0)) return { ok: false, reason: "No source price" };
    if (p.price > 0 && p.price !== p.sourcePrice) return { ok: false, reason: "Has a manually set Onespot price" };
    return { ok: true, price: p.sourcePrice, compareAtPrice: mrp(p.sourcePrice, p.sourceCompareAtPrice), variants: [] };
  }

  const active = p.variants.filter((v) => v.isActive);
  if (active.length === 0) return { ok: false, reason: "No active variants" };
  // Shopify names the only variant of a simple product "Default Title" — describe that as the product itself
  const subject = (title: string) => (/^default title$/i.test(title.trim()) ? "Product" : `Variant "${title}"`);
  const missing = active.find((v) => !(v.sourcePrice && v.sourcePrice > 0));
  if (missing) return { ok: false, reason: `${subject(missing.title)} has no source price` };
  const customised = p.variants.find((v) => v.price > 0 && v.sourcePrice !== null && v.price !== v.sourcePrice);
  if (customised) return { ok: false, reason: `${subject(customised.title)} has a manually set Onespot price` };

  const variants = p.variants
    .filter((v) => v.sourcePrice !== null && v.sourcePrice > 0)
    .map((v) => ({ id: v.id, price: v.sourcePrice as number, compareAtPrice: mrp(v.sourcePrice as number, v.sourceCompareAtPrice) }));
  const activeIds = new Set(active.map((v) => v.id));
  const lowest = Math.min(...variants.filter((v) => activeIds.has(v.id)).map((v) => v.price));
  const lowestVariant = variants.find((v) => activeIds.has(v.id) && v.price === lowest);
  return { ok: true, price: lowest, compareAtPrice: lowestVariant?.compareAtPrice ?? null, variants };
}

/** On a motorcycle-specific ECU listing the "source price" is the manufacturer's reference price, never a selling price. */
export const LISTING_SOURCE_PRICE_REASON = "The source price of this listing is the manufacturer's reference price. Set the Onespot price on its motorcycle record instead";

export type BulkApproveResult = {
  approved: number;
  changes: number;
  skipped: { productId: string; name: string; reason: string }[];
};

/**
 * Bulk admin action: approve the supplier's published price as the Onespot selling price for the selected products.
 * One transaction per product (a skip or failure never affects the others); every change is written to PriceChangeLog.
 */
export async function approveSourcePrices(productIds: string[], userId?: string | null, client?: PrismaClient): Promise<BulkApproveResult> {
  const db = client ?? (await defaultClient());
  const note = "Bulk: approved source price as Onespot price";
  const result: BulkApproveResult = { approved: 0, changes: 0, skipped: [] };
  for (const productId of [...new Set(productIds)]) {
    const r = await db.$transaction(async (tx) => {
      await lockProduct(tx, productId);
      const p = await tx.product.findUnique({ where: { id: productId }, include: { variants: true, powertronicListing: { select: { id: true } } } });
      if (!p) return { ok: false as const, name: productId, reason: "Product not found" };
      if (p.powertronicListing) return { ok: false as const, name: p.name, reason: LISTING_SOURCE_PRICE_REASON };
      const plan = planSourcePriceApproval(p);
      if (!plan.ok) return { ok: false as const, name: p.name, reason: plan.reason };
      let changes = 0;
      for (const v of plan.variants) {
        const before = p.variants.find((x) => x.id === v.id)!;
        changes += await logPriceChanges(tx, {
          productId,
          variantId: v.id,
          before,
          after: { price: v.price, compareAtPrice: v.compareAtPrice },
          userId,
          note,
        });
        await tx.productVariant.update({ where: { id: v.id }, data: { price: v.price, compareAtPrice: v.compareAtPrice } });
      }
      changes += await logPriceChanges(tx, {
        productId,
        before: p,
        after: { price: plan.price, compareAtPrice: plan.compareAtPrice, priceApproved: true },
        userId,
        note,
      });
      await tx.product.update({
        where: { id: productId },
        data: { price: plan.price, compareAtPrice: plan.compareAtPrice, priceApproved: true },
      });
      return { ok: true as const, changes };
    });
    if (r.ok) {
      result.approved++;
      result.changes += r.changes;
    } else {
      result.skipped.push({ productId, name: r.name, reason: r.reason });
    }
  }
  return result;
}

/**
 * Explicit admin action: copy source price(s) into the Onespot price fields as a STARTING POINT.
 * priceApproved stays (or becomes) false — the admin must still review and approve.
 */
export async function applySourcePriceAsStart(productId: string, userId?: string | null, client?: PrismaClient): Promise<PriceResult> {
  const db = client ?? (await defaultClient());
  return db.$transaction(async (tx): Promise<PriceResult> => {
    await lockProduct(tx, productId);
    const p = await tx.product.findUnique({ where: { id: productId }, include: { variants: true, powertronicListing: { select: { id: true } } } });
    if (!p) return { ok: false, error: "Product not found." };
    if (p.powertronicListing) return { ok: false, error: `${LISTING_SOURCE_PRICE_REASON}.` };
    if (p.sourcePrice === null && p.variants.every((v) => v.sourcePrice === null)) return { ok: false, error: "This product has no source price." };
    const note = "Started from source price (explicit admin action) — review before approving";
    let changes = 0;
    let lowest: number | null = null;
    for (const v of p.variants) {
      if (v.sourcePrice === null) continue;
      changes += await logPriceChanges(tx, { productId, variantId: v.id, before: v, after: { price: v.sourcePrice }, userId, note });
      await tx.productVariant.update({ where: { id: v.id }, data: { price: v.sourcePrice } });
      if (v.isActive && (lowest === null || v.sourcePrice < lowest)) lowest = v.sourcePrice;
    }
    const price = p.variants.length > 0 ? (lowest ?? p.sourcePrice ?? 0) : (p.sourcePrice ?? 0);
    changes += await logPriceChanges(tx, { productId, before: p, after: { price, priceApproved: false }, userId, note });
    await tx.product.update({ where: { id: productId }, data: { price, priceApproved: false } });
    return { ok: true, changes };
  });
}
