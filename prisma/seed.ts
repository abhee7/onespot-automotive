// Seeds the Onespot Automotive DEMO database. Destructive: wipes existing rows first.
// Run: npm run db:seed
import "dotenv/config";
import { existsSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  bikeSpecificProducts,
  brands,
  categories,
  customers,
  dealtBrands,
  enquiries,
  modifications,
  motorcycleBrands,
  motorcycles,
  orders,
  products as baseProducts,
  reviews,
} from "./seed-data";

const products = [...baseProducts, ...bikeSpecificProducts];

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const daysAgo = (n: number, hour = 11) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, (n * 17) % 60, 0, 0);
  return d;
};

const GALLERY = [
  "photo-1552306062-29a5560e1c31",
  "photo-1578552135865-25123ccd1fd4",
  "photo-1636761358757-0a616eb9e17e",
  "photo-1795189680389-c8cb90155fe2",
  "photo-1764747995649-e8cdc3d1dffb",
  "photo-1787783761662-e4b0e030697c",
  "photo-1611004061856-ccc3cbe944b2",
  "photo-1771402629441-95e637743f93",
  "photo-1690540293162-bfb097e68a34",
];
const unsplash = (id: string, w = 1600) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

async function wipe() {
  // order matters (FK constraints)
  await db.inventoryLog.deleteMany();
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.cartItem.deleteMany();
  await db.cart.deleteMany();
  await db.enquiry.deleteMany();
  await db.review.deleteMany();
  await db.address.deleteMany();
  await db.customer.deleteMany();
  await db.compatibility.deleteMany();
  await db.productImage.deleteMany();
  await db.product.deleteMany();
  await db.motorcycle.deleteMany();
  await db.motorcycleBrand.deleteMany();
  await db.brand.deleteMany();
  await db.category.deleteMany();
  await db.modificationImage.deleteMany();
  await db.modification.deleteMany();
  await db.mediaAsset.deleteMany();
  await db.storeSetting.deleteMany();
  await db.user.deleteMany();
}

async function main() {
  console.log("› Wiping demo database…");
  await wipe();

  console.log("› Settings & users");
  await db.storeSetting.create({
    data: {
      id: "default",
      // contact details intentionally left empty until supplied by the business
      businessHours: "Mon–Sat · 10:00–20:00 (sample)",
    },
  });
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@onespot.demo").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "OnespotDemo@2026";
  const admin = await db.user.create({
    data: { email: adminEmail, name: "Demo Admin", role: "ADMIN", passwordHash: await bcrypt.hash(adminPassword, 12) },
  });
  await db.user.create({
    data: {
      email: "staff@onespot.demo",
      name: "Demo Staff",
      role: "STAFF",
      passwordHash: await bcrypt.hash(process.env.SEED_STAFF_PASSWORD || "OnespotStaff@2026", 12),
    },
  });

  console.log("› Catalogue");
  const categoryId = new Map<string, string>();
  for (const c of categories) {
    const row = await db.category.create({ data: c });
    categoryId.set(c.slug, row.id);
  }
  const brandId = new Map<string, string>();
  for (const [i, b] of brands.entries()) {
    const row = await db.brand.create({ data: { ...b, isSample: true, sortOrder: 1000 + i * 10 } });
    brandId.set(b.slug, row.id);
  }
  // Real "brands we deal in" — logo attached only when the asset file is present.
  const missingLogos: string[] = [];
  for (const b of dealtBrands) {
    const hasLogo = existsSync(join(process.cwd(), "public", "images", "brands", b.logo));
    if (!hasLogo) missingLogos.push(b.name);
    await db.brand.create({
      data: {
        name: b.name,
        slug: b.slug,
        website: b.website,
        sortOrder: b.sortOrder,
        logoUrl: hasLogo ? `/images/brands/${b.logo}` : null,
        isSample: false,
        isActive: true,
      },
    });
  }
  if (missingLogos.length) console.log(`  ! Brands without logo files (hidden from logo wall): ${missingLogos.join(", ")}`);
  const motoBrandId = new Map<string, string>();
  for (const b of motorcycleBrands) {
    const row = await db.motorcycleBrand.create({ data: b });
    motoBrandId.set(b.slug, row.id);
  }
  const motoId = new Map<string, string>();
  for (const m of motorcycles) {
    const { brandSlug, ...rest } = m;
    const row = await db.motorcycle.create({ data: { ...rest, brandId: motoBrandId.get(brandSlug)! } });
    motoId.set(m.slug, row.id);
  }

  const productRow = new Map<string, { id: string; price: number; name: string; sku: string; image: string | null }>();
  for (const [i, p] of products.entries()) {
    const created = await db.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        shortDescription: p.shortDescription,
        description: p.description,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        stock: p.stock,
        lowStockThreshold: p.lowStockThreshold,
        specs: p.specs,
        features: p.features,
        tags: p.tags.map((t) => t.toLowerCase()),
        isFeatured: p.isFeatured,
        salesCount: p.salesCount,
        isSample: true,
        createdAt: daysAgo(120 - i * 3),
        categoryId: categoryId.get(p.categorySlug)!,
        brandId: brandId.get(p.brandSlug) ?? null,
        images: { create: p.images.map((img, idx) => ({ url: img.url, alt: img.alt, sortOrder: idx })) },
        compatibility: {
          create: p.compatibility
            .filter((c) => motoId.has(c.motorcycleSlug))
            .map((c) => ({
              motorcycleId: motoId.get(c.motorcycleSlug)!,
              yearFrom: c.yearFrom ?? null,
              yearTo: c.yearTo ?? null,
              notes: c.notes ?? null,
              verified: false,
            })),
        },
        inventoryLogs: {
          create: {
            change: p.stock,
            previousStock: 0,
            newStock: p.stock,
            reason: "INITIAL",
            note: "Initial demo stock",
            userId: admin.id,
            createdAt: daysAgo(120 - i * 3),
          },
        },
      },
    });
    productRow.set(p.slug, {
      id: created.id,
      price: p.price,
      name: p.name,
      sku: p.sku,
      image: p.images[0]?.url ?? null,
    });
    for (const img of p.images) {
      await db.mediaAsset.create({ data: { url: img.url, alt: img.alt, folder: "products", provider: "external" } });
    }
  }

  console.log("› Modifications, gallery, reviews");
  for (const m of modifications) {
    const { images, ...rest } = m;
    await db.modification.create({
      data: { ...rest, isSample: true, images: { create: images.map((img, idx) => ({ ...img, sortOrder: idx })) } },
    });
    for (const img of images) {
      await db.mediaAsset.create({ data: { url: img.url, alt: img.alt, folder: "modifications", provider: "external" } });
    }
  }
  for (const id of GALLERY) {
    await db.mediaAsset.create({
      data: { url: unsplash(id), alt: "Onespot rider gallery (sample photography)", folder: "gallery", provider: "external" },
    });
  }
  for (const [i, r] of reviews.entries()) {
    await db.review.create({
      data: {
        authorName: r.authorName,
        authorCity: r.authorCity,
        rating: Math.max(1, Math.min(5, r.rating)),
        title: r.title,
        body: r.body,
        isSample: true,
        productId: r.productSlug ? (productRow.get(r.productSlug)?.id ?? null) : null,
        createdAt: daysAgo(5 + i * 6),
      },
    });
  }

  console.log("› Customers, orders, enquiries");
  const customerId = new Map<string, string>();
  for (const [i, c] of customers.entries()) {
    const row = await db.customer.create({
      data: {
        name: c.name,
        email: c.email.toLowerCase(),
        phone: c.phone,
        isSample: true,
        createdAt: daysAgo(100 - i * 4),
        addresses: { create: { ...c.address, isDefault: true, label: "Home" } },
      },
    });
    customerId.set(c.email.toLowerCase(), row.id);
  }

  const sortedOrders = [...orders].sort((a, b) => b.daysAgo - a.daysAgo);
  const year = new Date().getFullYear();
  for (const [i, o] of sortedOrders.entries()) {
    const cust = customers.find((c) => c.email.toLowerCase() === o.customerEmail.toLowerCase());
    const custId = customerId.get(o.customerEmail.toLowerCase());
    if (!cust || !custId) continue;
    const lines = o.items
      .filter((it) => productRow.has(it.productSlug))
      .map((it) => {
        const p = productRow.get(it.productSlug)!;
        return {
          productId: p.id,
          productName: p.name,
          productSku: p.sku,
          imageUrl: p.image,
          unitPrice: p.price,
          quantity: it.quantity,
          lineTotal: p.price * it.quantity,
        };
      });
    if (!lines.length) continue;
    const subtotal = lines.reduce((n, l) => n + l.lineTotal, 0);
    const shippingFee = subtotal >= 4999 ? 0 : 149;
    const createdAt = daysAgo(o.daysAgo, 9 + (i % 10));
    await db.order.create({
      data: {
        orderNumber: `OSA-${year}-${String(i + 1).padStart(4, "0")}`,
        status: o.status,
        paymentStatus: o.status === "DELIVERED" ? "PAID" : "DEMO_UNPAID",
        subtotal,
        shippingFee,
        total: subtotal + shippingFee,
        notes: o.notes ?? null,
        isDemo: true,
        shipName: cust.name,
        shipPhone: cust.phone,
        shipEmail: cust.email.toLowerCase(),
        shipLine1: cust.address.line1,
        shipLine2: cust.address.line2 ?? null,
        shipCity: cust.address.city,
        shipState: cust.address.state,
        shipPostalCode: cust.address.postalCode,
        customerId: custId,
        createdAt,
        updatedAt: createdAt,
        items: { create: lines },
      },
    });
  }

  for (const e of enquiries) {
    await db.enquiry.create({
      data: {
        type: e.type,
        status: e.status,
        name: e.name,
        email: e.email?.toLowerCase() ?? null,
        phone: e.phone ?? null,
        subject: e.subject ?? null,
        message: e.message,
        bikeModel: e.bikeModel ?? null,
        productId: e.productSlug ? (productRow.get(e.productSlug)?.id ?? null) : null,
        customerId: e.email ? (customerId.get(e.email.toLowerCase()) ?? null) : null,
        isSample: true,
        createdAt: daysAgo(e.daysAgo, 15),
      },
    });
  }

  const counts = {
    categories: await db.category.count(),
    brands: await db.brand.count(),
    motorcycleBrands: await db.motorcycleBrand.count(),
    motorcycles: await db.motorcycle.count(),
    compatibility: await db.compatibility.count(),
    products: await db.product.count(),
    modifications: await db.modification.count(),
    reviews: await db.review.count(),
    customers: await db.customer.count(),
    orders: await db.order.count(),
    enquiries: await db.enquiry.count(),
    media: await db.mediaAsset.count(),
  };
  console.log("✓ Seed complete", counts);
  console.log(`  Admin login: ${adminEmail} / (SEED_ADMIN_PASSWORD)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
