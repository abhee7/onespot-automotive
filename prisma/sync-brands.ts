// Non-destructive: upserts the "brands we deal in" list and attaches logo files that exist in
// public/images/brands/. Safe to re-run after adding logo files. Never touches products or orders,
// and never overwrites a logo that an admin uploaded (anything not under /images/brands/).
// Run: npm run db:sync-brands  (a database that is not on this computer also needs --allow-remote)
import "dotenv/config";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { databaseOptions } from "../src/lib/db-connection";
import { describeDb } from "../scripts/security/db-target";
import { dealtBrands } from "./seed-data/dealt-brands";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
const target = describeDb(process.env.DATABASE_URL);
if (!target.isLocal && !process.argv.includes("--allow-remote")) {
  console.error(`Refusing to write to the database on "${target.host}", which is not on this computer. Add --allow-remote if that is intended.`);
  process.exit(1);
}
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(target.url)) });

async function main() {
  const withLogo: string[] = [];
  const missing: string[] = [];
  for (const b of dealtBrands) {
    const file = join(process.cwd(), "public", "images", "brands", b.logo);
    const bundled = existsSync(file) ? `/images/brands/${b.logo}` : null;
    const existing = await db.brand.findUnique({ where: { slug: b.slug } });
    const adminLogo = existing?.logoUrl && !existing.logoUrl.startsWith("/images/brands/") ? existing.logoUrl : null;
    const logoUrl = adminLogo ?? bundled;
    (logoUrl ? withLogo : missing).push(b.name);

    if (existing) {
      await db.brand.update({
        where: { id: existing.id },
        data: { logoUrl, website: existing.website ?? b.website, isSample: false },
      });
    } else {
      await db.brand.create({
        data: { name: b.name, slug: b.slug, website: b.website, sortOrder: b.sortOrder, logoUrl, isSample: false, isActive: true },
      });
    }
  }
  console.log(`✓ ${withLogo.length} brands with logos: ${withLogo.join(", ")}`);
  if (missing.length) console.log(`! ${missing.length} without logo (hidden from logo wall): ${missing.join(", ")}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
