// Catalogue sync CLI.  npx tsx scripts/catalogue-sync.ts [--import-ready] [--file path/to/extract.json]
// Syncs the extracted Red Rooster catalogue into staging; optionally imports every READY row as a DRAFT /
// NEEDS_REVIEW product. Nothing is ever published and prices are never copied to Onespot prices.
// Uses DATABASE_URL_UNPOOLED || DATABASE_URL, same as prisma/seed.ts. Never import "server-only" modules here.
import "dotenv/config";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { syncFromExtract } from "../src/services/admin/catalogue/sync";
import { importAllReady } from "../src/services/admin/catalogue/import";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function main() {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf("--file");
  const file = fileIdx >= 0 && args[fileIdx + 1] ? args[fileIdx + 1] : join(process.cwd(), "data", "red-rooster-products.json");
  console.log(`Catalogue sync → ${new URL(url!).host}`);

  const sync = await syncFromExtract(db, file, null);
  console.log(`Synced ${sync.total} products: ${sync.created} new, ${sync.updated} updated, ${sync.conflicts} conflicts, ${sync.duplicates} possible duplicates.`);
  console.log("Status counts:", sync.byStatus);

  if (args.includes("--import-ready")) {
    const r = await importAllReady(db, null);
    console.log(
      `Imported ${r.imported} (skipped ${r.skipped}, failed ${r.failed}): ${r.variants} variants, ${r.images} images, ${r.fitment} fitment rows, ${r.motorcyclesCreatedInactive} motorcycles created inactive.`,
    );
    for (const e of r.errors.slice(0, 10)) console.log(`  FAILED ${e.title}: ${e.error}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
