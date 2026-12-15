// Onespot Automotive — NON-DESTRUCTIVE bootstrap seed.
// Upserts structural reference data only: store settings, the first admin/staff users (only if missing),
// categories, motorcycle brands/models and the "brands we deal in". It never deletes rows and never
// creates demo products, customers, orders, enquiries, reviews or modifications.
// Run: npm run db:seed   (safe to re-run; safe against production)
import "dotenv/config";
import { existsSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { ensureEcuCategory } from "../src/services/admin/ecu-category";
import { categories, dealtBrands, motorcycleBrands, motorcycles } from "./seed-data";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function ensureUser(email: string, name: string, role: "ADMIN" | "STAFF", password: string | undefined) {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return "kept";
  if (!password) return "skipped (no password env)";
  await db.user.create({ data: { email, name, role, passwordHash: await bcrypt.hash(password, 12) } });
  return "created";
}

async function main() {
  console.log(`Seeding (non-destructive) → ${new URL(url!).host}`);

  await db.storeSetting.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } });

  // well-known fallback passwords are only ever used against a local database (never trust NODE_ENV alone)
  const host = new URL(url!).hostname;
  const isProd = process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  const admin = await ensureUser(
    (process.env.SEED_ADMIN_EMAIL || "admin@onespot.demo").toLowerCase(),
    "Admin",
    "ADMIN",
    process.env.SEED_ADMIN_PASSWORD || (isProd ? undefined : "OnespotDemo@2026"),
  );
  const staff = await ensureUser(
    "staff@onespot.demo",
    "Staff",
    "STAFF",
    process.env.SEED_STAFF_PASSWORD || (isProd ? undefined : "OnespotStaff@2026"),
  );

  // main categories first, so a subcategory always finds its parent; existing rows keep their admin edits and parent
  for (const { parentSlug, ...c } of [...categories].sort((a, b) => Number(!!a.parentSlug) - Number(!!b.parentSlug))) {
    const parent = parentSlug ? await db.category.findUnique({ where: { slug: parentSlug }, select: { id: true } }) : null;
    if (parentSlug && !parent) throw new Error(`Category "${c.slug}": parent "${parentSlug}" not found`);
    await db.category.upsert({ where: { slug: c.slug }, update: {}, create: { ...c, parentId: parent?.id ?? null } });
  }
  // a new row starts hidden: an admin shows it once it has products
  await ensureEcuCategory(db);

  const motoBrandId = new Map<string, string>();
  for (const b of motorcycleBrands) {
    const row = await db.motorcycleBrand.upsert({ where: { slug: b.slug }, update: {}, create: b });
    motoBrandId.set(b.slug, row.id);
  }
  for (const m of motorcycles) {
    const { brandSlug, ...rest } = m;
    await db.motorcycle.upsert({ where: { slug: m.slug }, update: {}, create: { ...rest, brandId: motoBrandId.get(brandSlug)! } });
  }

  let logos = 0;
  for (const b of dealtBrands) {
    const bundled = existsSync(join(process.cwd(), "public", "images", "brands", b.logo)) ? `/images/brands/${b.logo}` : null;
    const existing = await db.brand.findUnique({ where: { slug: b.slug } });
    if (existing) {
      // only fill a missing logo/website; never overwrite admin edits
      await db.brand.update({
        where: { id: existing.id },
        data: { logoUrl: existing.logoUrl ?? bundled, website: existing.website ?? b.website },
      });
    } else {
      await db.brand.create({
        data: { name: b.name, slug: b.slug, website: b.website, sortOrder: b.sortOrder, logoUrl: bundled, isSample: false },
      });
    }
    if (bundled) logos++;
  }

  console.log("✓ Seed complete", {
    users: { admin, staff },
    categories: await db.category.count(),
    motorcycleBrands: await db.motorcycleBrand.count(),
    motorcycles: await db.motorcycle.count(),
    brands: await db.brand.count(),
    brandLogoFiles: logos,
    products: await db.product.count(),
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
