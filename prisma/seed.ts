// Onespot Automotive — NON-DESTRUCTIVE bootstrap seed.
// Upserts structural reference data only: store settings, the first admin/staff users (only while there is no admin),
// categories, motorcycle brands/models and the "brands we deal in". It never deletes rows and never
// creates demo products, customers, orders, enquiries, reviews or modifications.
// Run: npm run db:seed   (safe to re-run; safe against production)
// No password is ever written here: accounts get one from the environment, or a random one on this computer only.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { databaseOptions } from "../src/lib/db-connection";
import { ADMIN_ROLES } from "../src/lib/auth/permissions";
import { passwordProblem } from "../src/lib/auth/password-policy";
import { ensureEcuCategory } from "../src/services/admin/ecu-category";
import { cliDatabase } from "../scripts/security/db-target";
import { categories, dealtBrands, motorcycleBrands, motorcycles } from "./seed-data";

const target = cliDatabase();
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(target.url)) });
/** Printed once at the end, and only for a database on this computer. */
const generated: { email: string; password: string }[] = [];

/**
 * Creates a first account. The password comes from the environment, or on this computer only a random one is made.
 * On a remote database without a password in the environment nothing is created.
 */
async function createFirstUser(email: string, name: string, role: "SUPER_ADMIN" | "STAFF", fromEnv: string | undefined) {
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) return "kept (email already used)";
  let password = fromEnv;
  if (!password) {
    if (!target.isLocal) return "skipped (set a password in the environment)";
    password = randomBytes(18).toString("base64url");
    generated.push({ email, password });
  }
  const problem = passwordProblem(password, [email.split("@")[0], name]);
  if (problem) return `skipped (password refused: ${problem})`;
  await db.user.create({ data: { email, name, role, passwordHash: await bcrypt.hash(password, 12), passwordChangedAt: new Date() } });
  return `created as ${role}`;
}

async function main() {
  console.log(`Seeding (non-destructive) → ${target.host}${target.isLocal ? " (this computer)" : ""}`);

  await db.storeSetting.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } });

  // Accounts only on a fresh database: once any admin exists, nobody is added and nothing about anyone changes.
  // The first admin is the Super Admin; on an existing database use scripts/admin-account.ts make-super instead.
  const admins = await db.user.count({ where: { role: { in: [...ADMIN_ROLES] } } });
  const users = admins
    ? { admin: "kept (an admin already exists)", staff: "kept (an admin already exists)" }
    : {
        admin: await createFirstUser((process.env.SEED_ADMIN_EMAIL || "admin@onespot.demo").toLowerCase(), "Admin", "SUPER_ADMIN", process.env.SEED_ADMIN_PASSWORD),
        staff: await createFirstUser("staff@onespot.demo", "Staff", "STAFF", process.env.SEED_STAFF_PASSWORD),
      };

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
    users,
    categories: await db.category.count(),
    motorcycleBrands: await db.motorcycleBrand.count(),
    motorcycles: await db.motorcycle.count(),
    brands: await db.brand.count(),
    brandLogoFiles: logos,
    products: await db.product.count(),
  });
  if (generated.length && target.isLocal) {
    console.log("\nNew local sign-ins (shown once, not stored anywhere; change them after signing in):");
    for (const g of generated) console.log(`  ${g.email}  ${g.password}`);
    console.log("Two-factor sign-in is set up at the first sign-in.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
