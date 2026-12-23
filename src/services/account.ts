import type { Prisma, PrismaClient } from "@/generated/prisma/client";

// Customer accounts, our side. No Next.js imports, so the actions and the tests share it.
// Every function that returns orders takes the customer id of the signed-in person and filters on it in the query itself.

/**
 * Connects a Supabase account to its customer record. Call it ONLY right after Supabase accepted a one-time link that was
 * sent to `email`: that is the proof that this person may see the orders placed with that address.
 */
export async function linkAccount(client: Pick<PrismaClient, "$transaction">, account: { authUserId: string; email: string; name?: unknown }): Promise<{ customerId: string; isNew: boolean }> {
  const email = account.email.trim().toLowerCase();
  return client.$transaction(async (tx) => {
    const linked = await tx.customer.findUnique({ where: { authUserId: account.authUserId }, select: { id: true } });
    if (linked) return { customerId: linked.id, isNew: false };
    const typed = typeof account.name === "string" ? account.name.trim().slice(0, 80) : "";
    // a customer who ordered as a guest keeps the stored name and phone; the account only gets connected. When the address
    // was connected to an older account (deleted at Supabase), whoever owns the mailbox now takes over.
    const customer = await tx.customer.upsert({
      where: { email },
      update: { authUserId: account.authUserId },
      create: { email, name: typed.length >= 2 ? typed : email.split("@")[0].slice(0, 80), authUserId: account.authUserId },
      select: { id: true },
    });
    return { customerId: customer.id, isNew: true };
  });
}

/** Demo orders are shown only while the shop itself is a demo, as on the order support page. */
const visible = (customerId: string, demoMode: boolean): Prisma.OrderWhereInput => ({ customerId, ...(demoMode ? {} : { isDemo: false }) });

export function accountOrders(db: Pick<PrismaClient, "order">, customerId: string, demoMode: boolean) {
  return db.order.findMany({
    where: visible(customerId, demoMode),
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      orderNumber: true,
      status: true,
      total: true,
      isDemo: true,
      createdAt: true,
      items: { select: { id: true, productName: true, imageUrl: true, quantity: true }, orderBy: { id: "asc" } },
    },
  });
}

/** One order, only when it belongs to this customer. Someone else's order number gives null, like one that does not exist. */
export function accountOrder(db: Pick<PrismaClient, "order">, customerId: string, orderNumber: string, demoMode: boolean) {
  return db.order.findFirst({
    where: { ...visible(customerId, demoMode), orderNumber },
    select: {
      orderNumber: true,
      status: true,
      paymentStatus: true,
      subtotal: true,
      shippingFee: true,
      discount: true,
      total: true,
      isDemo: true,
      createdAt: true,
      deliveredAt: true,
      shipName: true,
      shipPhone: true,
      shipLine1: true,
      shipLine2: true,
      shipCity: true,
      shipState: true,
      shipPostalCode: true,
      items: {
        select: { id: true, productName: true, productSku: true, variantTitle: true, imageUrl: true, unitPrice: true, quantity: true, lineTotal: true },
        orderBy: { id: "asc" },
      },
    },
  });
}

export type CheckoutPrefill = { name: string; email: string; phone: string; line1: string; line2: string; city: string; state: string; postalCode: string };

/**
 * What the checkout may fill in. Address and phone come only from an order placed while signed in: anyone can type any
 * email address into a guest checkout, and a stranger's address must never be suggested for someone's next parcel.
 */
export async function checkoutPrefill(db: Pick<PrismaClient, "order">, account: { customerId: string; email: string }): Promise<Partial<CheckoutPrefill>> {
  const last = await db.order.findFirst({
    where: { customerId: account.customerId, placedByAccount: true },
    orderBy: { createdAt: "desc" },
    select: { shipName: true, shipPhone: true, shipLine1: true, shipLine2: true, shipCity: true, shipState: true, shipPostalCode: true },
  });
  if (!last) return { email: account.email };
  return {
    email: account.email,
    name: last.shipName,
    phone: last.shipPhone,
    line1: last.shipLine1,
    line2: last.shipLine2 ?? "",
    city: last.shipCity,
    state: last.shipState,
    postalCode: last.shipPostalCode,
  };
}
