"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getStoreSettings, shippingFor } from "@/lib/settings";
import { clientIp, overLimit } from "@/lib/rate-limit";
import { cartItemsSchema, checkoutSchema, enquirySchema } from "@/validations/storefront";
import type { ActionResult } from "@/types";

export type PlacedOrder = {
  orderNumber: string;
  total: number;
  subtotal: number;
  shippingFee: number;
  itemCount: number;
  email: string;
};

/** Time-based order number (OSA-2026-4821937-52): monotonic per ms + random suffix, so no count() race. */
function nextOrderNumber(): string {
  const year = new Date().getFullYear();
  const stamp = String(Date.now()).slice(-7);
  const rand = String(Math.floor(Math.random() * 100)).padStart(2, "0");
  return `OSA-${year}-${stamp}${rand}`;
}

const TEN_MIN = 10 * 60 * 1000;

/**
 * DEMO checkout. Never takes payment. Prices, stock and shipping are recomputed
 * on the server from the database — client-supplied prices are ignored.
 */
export async function placeDemoOrder(
  rawCustomer: unknown,
  rawItems: unknown,
): Promise<ActionResult<PlacedOrder>> {
  const customer = checkoutSchema.safeParse(rawCustomer);
  if (!customer.success) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: customer.error.flatten().fieldErrors };
  }
  const items = cartItemsSchema.safeParse(rawItems);
  if (!items.success) return { ok: false, error: items.error.issues[0]?.message ?? "Invalid cart" };
  if (overLimit(`order:${await clientIp()}`, 8, TEN_MIN)) {
    return { ok: false, error: "Too many orders from this device. Please wait a few minutes and try again." };
  }

  // merge duplicate lines
  const qtyById = new Map<string, number>();
  for (const i of items.data) qtyById.set(i.productId, Math.min(10, (qtyById.get(i.productId) ?? 0) + i.quantity));

  const settings = await getStoreSettings();
  const c = customer.data;

  try {
    const order = await db.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: [...qtyById.keys()] }, isActive: true },
        include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
      });
      if (products.length !== qtyById.size) {
        throw new CheckoutError("Some items in your cart are no longer available. Please review your cart.");
      }
      for (const p of products) {
        const q = qtyById.get(p.id)!;
        if (p.stock < q) {
          throw new CheckoutError(
            p.stock <= 0 ? `${p.name} is out of stock.` : `Only ${p.stock} × ${p.name} left in stock.`,
          );
        }
      }

      const lines = products.map((p) => {
        const quantity = qtyById.get(p.id)!;
        return {
          productId: p.id,
          productName: p.name,
          productSku: p.sku,
          imageUrl: p.images[0]?.url ?? null,
          unitPrice: p.price,
          quantity,
          lineTotal: p.price * quantity,
        };
      });
      const subtotal = lines.reduce((n, l) => n + l.lineTotal, 0);
      const shippingFee = shippingFor(subtotal, settings);
      const total = subtotal + shippingFee;

      const cust = await tx.customer.upsert({
        where: { email: c.email },
        update: { name: c.name, phone: c.phone },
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
          orderNumber: nextOrderNumber(),
          customerId: cust.id,
          subtotal,
          shippingFee,
          total,
          notes: c.notes || null,
          isDemo: true,
          shipName: c.name,
          shipPhone: c.phone,
          shipEmail: c.email,
          shipLine1: c.line1,
          shipLine2: c.line2 || null,
          shipCity: c.city,
          shipState: c.state,
          shipPostalCode: c.postalCode,
          items: { create: lines },
        },
      });

      // decrement stock atomically + inventory log
      for (const l of lines) {
        const updated = await tx.product.updateMany({
          where: { id: l.productId, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity }, salesCount: { increment: l.quantity } },
        });
        if (updated.count !== 1) throw new CheckoutError(`${l.productName} just sold out. Please update your cart.`);
        const after = await tx.product.findUniqueOrThrow({ where: { id: l.productId }, select: { stock: true } });
        await tx.inventoryLog.create({
          data: {
            productId: l.productId,
            orderId: created.id,
            change: -l.quantity,
            previousStock: after.stock + l.quantity,
            newStock: after.stock,
            reason: "SALE",
            note: `Demo order ${created.orderNumber}`,
          },
        });
      }

      return { created, subtotal, shippingFee, total, itemCount: lines.reduce((n, l) => n + l.quantity, 0) };
    });

    revalidatePath("/admin", "layout");
    return {
      ok: true,
      data: {
        orderNumber: order.created.orderNumber,
        total: order.total,
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        itemCount: order.itemCount,
        email: c.email,
      },
    };
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, error: e.message };
    console.error("placeDemoOrder failed", e);
    return { ok: false, error: "We couldn't place your order right now. Please try again." };
  }
}

class CheckoutError extends Error {}

/** Re-prices cart lines from the database (used by cart/checkout to show authoritative prices & stock). */
export async function validateCart(rawItems: unknown): Promise<
  ActionResult<{ lines: { productId: string; price: number; stock: number; available: boolean; name: string }[] }>
> {
  const parsed = cartItemsSchema.safeParse(rawItems);
  if (!parsed.success) return { ok: true, data: { lines: [] } };
  const products = await db.product.findMany({
    where: { id: { in: parsed.data.map((i) => i.productId) } },
    select: { id: true, price: true, stock: true, isActive: true, name: true },
  });
  return {
    ok: true,
    data: {
      lines: products.map((p) => ({ productId: p.id, price: p.price, stock: p.stock, available: p.isActive && p.stock > 0, name: p.name })),
    },
  };
}

export async function submitEnquiry(raw: unknown): Promise<ActionResult> {
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;
  if (!d.email && !d.phone) {
    return { ok: false, error: "Add an email or phone number so we can reply.", fieldErrors: { email: ["Email or phone is required"] } };
  }
  if (overLimit(`enquiry:${await clientIp()}`, 6, TEN_MIN)) {
    return { ok: false, error: "You've sent several messages already. Please wait a few minutes, or reach us on WhatsApp." };
  }
  let productId: string | null = null;
  if (d.productId) {
    const p = await db.product.findUnique({ where: { id: d.productId }, select: { id: true } });
    productId = p?.id ?? null;
  }
  try {
    const customer = d.email ? await db.customer.findUnique({ where: { email: d.email }, select: { id: true } }) : null;
    await db.enquiry.create({
      data: {
        type: d.type,
        name: d.name,
        email: d.email || null,
        phone: d.phone || null,
        subject: d.subject || null,
        message: d.message,
        bikeModel: d.bikeModel || null,
        productId,
        customerId: customer?.id ?? null,
      },
    });
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    console.error("submitEnquiry failed", e);
    return { ok: false, error: "We couldn't send your message right now. Please try again." };
  }
}

/** Fire-and-forget log when a visitor taps a WhatsApp enquiry button for a product. */
export async function logWhatsAppEnquiry(productId: string): Promise<void> {
  if (typeof productId !== "string" || productId.length > 50) return;
  // silent cap: analytics-style log, never worth an error for the visitor
  if (overLimit(`wa:${await clientIp()}`, 20, TEN_MIN)) return;
  const p = await db.product.findUnique({ where: { id: productId }, select: { id: true, name: true } });
  if (!p) return;
  await db.enquiry.create({
    data: {
      type: "WHATSAPP",
      name: "WhatsApp visitor",
      message: `Opened a WhatsApp enquiry for ${p.name}.`,
      productId: p.id,
    },
  });
}
