import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { POLICIES_UPDATED } from "@/content/policies";
import { shippingFor, type ShippingRule } from "@/lib/shipping";
import { isElectricalProduct, needsFitmentConfirmation, type CartFitRow, type LineFitment } from "@/lib/policy/fitment";
import { isSuppliedToOrder } from "@/lib/supply";
import type { CheckoutInput } from "@/validations/storefront";
import { variantStockTotal } from "./stock";
import { publicImageWhere, publicProductWhere, purchasableVariantWhere } from "./visibility";

// Checkout core. Deliberately free of Next.js / `server-only` imports so the server action and
// scripts/tests share one implementation. Never takes payment: an order is either a demo or a real order whose payment the
// owner arranges with the customer afterwards (StoreSetting.demoMode decides).

export class CheckoutError extends Error {
  /** the checkout field the message belongs to, when there is one */
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

export type CartInputItem = { productId: string; variantId?: string | null; quantity: number };

export type PlacedOrder = {
  orderNumber: string;
  total: number;
  subtotal: number;
  shippingFee: number;
  itemCount: number;
  email: string;
  isDemo: boolean;
};

export const MAX_PER_LINE = 10;
/** Real orders still waiting for payment that one phone number or email address may have open at once. */
export const MAX_OPEN_UNPAID = 3;

/** The 10-digit mobile number, however it was typed (+91, spaces, dashes). */
export function normalisePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

export function lineKey(productId: string, variantId?: string | null): string {
  return variantId ? `${productId}::${variantId}` : productId;
}

/** OSA-2026-000123: the year in India and a 6-digit running number (15 characters, so it also fits invoice numbering). */
export function formatOrderNumber(n: number, at: Date = new Date()): string {
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(at);
  return `OSA-${year}-${String(n).padStart(6, "0")}`;
}

/**
 * The next order number, from a Postgres sequence: every call gets a different number, even from simultaneous checkouts,
 * so two orders can never collide (the old time-based number repeated every few hours). A rolled-back checkout leaves a gap.
 */
export async function nextOrderNumber(tx: Pick<Prisma.TransactionClient, "$queryRaw">): Promise<string> {
  const [row] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('order_number_seq') AS n`;
  return formatOrderNumber(Number(row.n));
}

/** Merges duplicate lines (same product + variant) and caps each line at MAX_PER_LINE. */
export function mergeItems(items: CartInputItem[]): CartInputItem[] {
  const merged = new Map<string, CartInputItem>();
  for (const i of items) {
    const variantId = i.variantId || null;
    const key = lineKey(i.productId, variantId);
    const prev = merged.get(key);
    merged.set(key, {
      productId: i.productId,
      variantId,
      quantity: Math.min(MAX_PER_LINE, (prev?.quantity ?? 0) + i.quantity),
    });
  }
  return [...merged.values()];
}

export type ResolvedLine = {
  productId: string;
  variantId: string | null;
  variantTitle: string | null;
  name: string;
  sku: string;
  imageUrl: string | null;
  /** Authoritative Onespot price from the database (variant price if a variant is used). */
  unitPrice: number;
  /** Stock of the variant when a variant is used, else of the product. */
  stock: number;
  /** Can be ordered without stock; nothing is deducted for it. */
  toOrder: boolean;
  quantity: number;
  /** false when the product/variant is not public, not purchasable or needs an option choice. */
  available: boolean;
  reason?: string;
  /** What the part is known to fit; null for universal parts. */
  fitment: LineFitment | null;
  /** Electrical or ECU part: shown with the installation warning and needs the compatibility confirmation. */
  electrical: boolean;
};

type FitSource = {
  sku: string;
  category: { slug: string; parent: { slug: string } | null };
  powertronicListing: { modelName: string; variant: string | null; yearLabel: string; status: string; manufacturer: { name: string } } | null;
  compatibility: {
    yearFrom: number | null;
    yearTo: number | null;
    years: number[];
    verified: boolean | null;
    motorcycle: { slug: string; model: string; yearFrom: number; yearTo: number | null; isActive: boolean; brand: { name: string; isActive: boolean } };
  }[];
};

/** The fitment and electrical flags of one product, from the same data the product page uses. */
export function lineFitment(p: FitSource): { fitment: LineFitment | null; electrical: boolean } {
  const l = p.powertronicListing;
  const electrical = isElectricalProduct({ sku: p.sku, categorySlug: p.category.slug, parentCategorySlug: p.category.parent?.slug, isPerformanceListing: !!l });
  if (l) {
    const motorcycle = `${l.manufacturer.name} ${l.modelName}${l.variant ? `, ${l.variant}` : ""} (${l.yearLabel})`;
    return { electrical, fitment: { kind: "listing", motorcycle, verified: l.status === "OFFICIALLY_VERIFIED" } };
  }
  const rows: CartFitRow[] = p.compatibility
    .filter((c) => c.motorcycle.isActive && c.motorcycle.brand.isActive)
    .map((c) => ({
      motorcycleSlug: c.motorcycle.slug,
      brandName: c.motorcycle.brand.name,
      model: c.motorcycle.model,
      yearFrom: c.yearFrom ?? c.motorcycle.yearFrom,
      yearTo: c.yearTo ?? c.motorcycle.yearTo,
      years: c.years ?? [],
      verified: c.verified === true,
    }));
  return { electrical, fitment: rows.length ? { kind: "list", rows } : null };
}

const isDefaultTitle = (t: string) => /^default title$/i.test(t.trim());

/**
 * Re-prices cart lines from the database. Non-public products and unknown / inactive / unpriced
 * variants come back `available: false`. Client-supplied prices are never read.
 */
export async function resolveCart(client: Pick<Prisma.TransactionClient, "product">, items: CartInputItem[]): Promise<ResolvedLine[]> {
  const products = await client.product.findMany({
    where: { ...publicProductWhere, id: { in: [...new Set(items.map((i) => i.productId))] } },
    include: {
      images: { where: publicImageWhere, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      variants: { where: purchasableVariantWhere, orderBy: [{ position: "asc" }, { price: "asc" }] },
      powertronicListing: { select: { id: true, modelName: true, variant: true, yearLabel: true, status: true, manufacturer: { select: { name: true } } } },
      category: { select: { slug: true, parent: { select: { slug: true } } } },
      compatibility: {
        select: {
          yearFrom: true,
          yearTo: true,
          years: true,
          verified: true,
          motorcycle: { select: { slug: true, model: true, yearFrom: true, yearTo: true, isActive: true, brand: { select: { name: true, isActive: true } } } },
        },
      },
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  return items.map((i): ResolvedLine => {
    const gone = (name: string): ResolvedLine => ({
      productId: i.productId,
      variantId: i.variantId ?? null,
      variantTitle: null,
      name,
      sku: "",
      imageUrl: null,
      unitPrice: 0,
      stock: 0,
      toOrder: false,
      quantity: i.quantity,
      available: false,
      reason: "Some items in your cart are no longer available. Please review your cart.",
      fitment: null,
      electrical: false,
    });
    const p = byId.get(i.productId);
    if (!p) return gone("Unavailable item");
    const total = p.variants.length ? variantStockTotal(p.variants) : p.stock;
    const base = { productId: p.id, name: p.name, imageUrl: p.images[0]?.url ?? null, quantity: i.quantity, toOrder: isSuppliedToOrder(p, total), ...lineFitment(p) };

    if (i.variantId) {
      const v = p.variants.find((x) => x.id === i.variantId);
      if (!v) return { ...gone(p.name), reason: `${p.name} is no longer available in that option. Please choose again.` };
      return {
        ...base,
        variantId: v.id,
        variantTitle: isDefaultTitle(v.title) ? null : v.title,
        sku: v.sku ?? p.sku,
        unitPrice: v.price,
        stock: v.stock,
        available: true,
      };
    }
    // no variant chosen: only valid for products sold at product level
    if (p.variants.length > 0 || p.price <= 0) {
      return { ...gone(p.name), reason: `Please choose an option for ${p.name}.` };
    }
    return { ...base, variantId: null, variantTitle: null, sku: p.sku, unitPrice: p.price, stock: p.stock, available: true };
  });
}

/**
 * Places an order (demo or real, unpaid either way) in one transaction: re-prices from the DB, rejects non-public items, checks stock at
 * variant (or product) level and decrements it atomically, snapshotting variantId / variantTitle on each line.
 * Supplied-to-order lines skip the stock check and the deduction, and are marked so a cancellation returns nothing.
 */
export async function placeOrder(
  client: Pick<PrismaClient, "$transaction">,
  customer: CheckoutInput,
  rawItems: CartInputItem[],
  shipping: ShippingRule,
  isDemo: boolean,
  /** The signed-in customer, taken from their checked session. Never from anything the browser sent. */
  accountCustomerId: string | null = null,
): Promise<PlacedOrder> {
  const items = mergeItems(rawItems);
  const c = customer;

  return client.$transaction(async (tx) => {
    if (!isDemo) {
      const phone = normalisePhone(c.phone);
      const open = await tx.order.findMany({
        where: { isDemo: false, paymentStatus: "UNPAID", status: { notIn: ["CANCELLED", "RETURNED", "DELIVERED"] }, OR: [{ shipEmail: c.email }, { shipPhone: { endsWith: phone.slice(-4) } }] },
        select: { shipEmail: true, shipPhone: true },
        take: 50,
      });
      const mine = open.filter((o) => o.shipEmail === c.email || normalisePhone(o.shipPhone) === phone);
      if (mine.length >= MAX_OPEN_UNPAID) {
        throw new CheckoutError(`You already have ${mine.length} orders waiting for payment. Please contact us to complete or cancel them before placing another.`);
      }
    }
    // the schema already refuses a missing acknowledgement; checked again here because scripts call placeOrder directly
    if (c.policyAccepted !== true) throw new CheckoutError("Please confirm you have read the No Returns or Exchanges policy.");
    const resolved = await resolveCart(tx, items);
    for (const r of resolved) {
      if (!r.available) throw new CheckoutError(r.reason ?? "Some items in your cart are no longer available.");
      const label = r.variantTitle ? `${r.name} (${r.variantTitle})` : r.name;
      if (!r.toOrder && r.stock < r.quantity) {
        throw new CheckoutError(r.stock <= 0 ? `${label} is out of stock.` : `Only ${r.stock} × ${label} left in stock.`);
      }
    }
    const fitmentSpecific = resolved.some(needsFitmentConfirmation);
    if (fitmentSpecific && c.fitmentConfirmed !== true) {
      throw new CheckoutError("Please confirm that the parts in your cart match your motorcycle (make, model, variant and year).", "fitmentConfirmed");
    }

    const lines = resolved.map((r) => ({
      productId: r.productId,
      variantId: r.variantId,
      variantTitle: r.variantTitle,
      productName: r.name,
      productSku: r.sku,
      imageUrl: r.imageUrl,
      unitPrice: r.unitPrice,
      quantity: r.quantity,
      lineTotal: r.unitPrice * r.quantity,
      suppliedToOrder: r.toOrder,
    }));
    const subtotal = lines.reduce((n, l) => n + l.lineTotal, 0);
    const shippingFee = shippingFor(subtotal, shipping);
    const total = subtotal + shippingFee;

    // an existing customer keeps the stored name and phone: anyone can type any email address here, and the order
    // itself keeps what was typed (shipName / shipPhone)
    const cust = accountCustomerId
      ? await tx.customer.findUniqueOrThrow({ where: { id: accountCustomerId } })
      : await tx.customer.upsert({
          where: { email: c.email },
          update: {},
          create: { name: c.name, email: c.email, phone: c.phone },
        });
    const hasAddress = await tx.address.findFirst({
      where: { customerId: cust.id, line1: c.line1, postalCode: c.postalCode },
    });
    if (!hasAddress) {
      await tx.address.create({
        data: {
          customerId: cust.id,
          line1: c.line1,
          line2: c.line2 || null,
          city: c.city,
          state: c.state,
          postalCode: c.postalCode,
          isDefault: !(await tx.address.count({ where: { customerId: cust.id } })),
        },
      });
    }

    const created = await tx.order.create({
      data: {
        orderNumber: await nextOrderNumber(tx),
        customerId: cust.id,
        ...(accountCustomerId ? { placedByAccount: true } : {}),
        subtotal,
        shippingFee,
        total,
        notes: c.notes || null,
        isDemo,
        paymentStatus: isDemo ? "DEMO_UNPAID" : "UNPAID",
        paymentMethod: isDemo ? "DEMO" : "OFFLINE",
        shipName: c.name,
        shipPhone: c.phone,
        shipEmail: c.email,
        shipLine1: c.line1,
        shipLine2: c.line2 || null,
        shipCity: c.city,
        shipState: c.state,
        shipPostalCode: c.postalCode,
        policyAcceptedAt: new Date(),
        policyVersion: POLICIES_UPDATED,
        fitmentConfirmedAt: fitmentSpecific ? new Date() : null,
        items: { create: lines },
      },
    });

    // decrement stock atomically (variant when used, else product) + inventory log
    for (const l of lines) {
      const label = l.variantTitle ? `${l.productName} (${l.variantTitle})` : l.productName;
      if (l.suppliedToOrder) {
        // nothing in stock to deduct, so there is no inventory movement either
        await tx.product.update({ where: { id: l.productId }, data: { salesCount: { increment: l.quantity } } });
        continue;
      }
      let after: number;
      if (l.variantId) {
        const updated = await tx.productVariant.updateMany({
          where: { id: l.variantId, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity } },
        });
        if (updated.count !== 1) throw new CheckoutError(`${label} just sold out. Please update your cart.`);
        after = (await tx.productVariant.findUniqueOrThrow({ where: { id: l.variantId }, select: { stock: true } })).stock;
        // Product.stock mirrors the total of its active variants (services/stock); the sold variant is active
        await tx.product.update({ where: { id: l.productId }, data: { salesCount: { increment: l.quantity }, stock: { decrement: l.quantity } } });
      } else {
        const updated = await tx.product.updateMany({
          where: { id: l.productId, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity }, salesCount: { increment: l.quantity } },
        });
        if (updated.count !== 1) throw new CheckoutError(`${label} just sold out. Please update your cart.`);
        after = (await tx.product.findUniqueOrThrow({ where: { id: l.productId }, select: { stock: true } })).stock;
      }
      await tx.inventoryLog.create({
        data: {
          productId: l.productId,
          orderId: created.id,
          change: -l.quantity,
          previousStock: after + l.quantity,
          newStock: after,
          reason: "SALE",
          note: `${isDemo ? "Demo order" : "Order"} ${created.orderNumber}${l.variantTitle ? ` · ${l.variantTitle}` : ""}`,
        },
      });
    }

    return {
      orderNumber: created.orderNumber,
      total,
      subtotal,
      shippingFee,
      itemCount: lines.reduce((n, l) => n + l.quantity, 0),
      email: c.email,
      isDemo,
    };
  });
}
