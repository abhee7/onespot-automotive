// Catalogue sync CLI.
//   npx tsx scripts/catalogue-sync.ts [--source red-rooster-performance] [--dry-run] [--import-ready] [--file extract.json] [--allow-remote]
//   npx tsx --conditions=react-server scripts/catalogue-sync.ts --source race-dynamics --import-ready [--only fuelx|powertronic]
//   npx tsx scripts/catalogue-sync.ts --fuelx-research data/fuelx-research.json [--dry-run]   (after the FuelX import)
// Syncs an extracted manufacturer catalogue into staging; optionally imports every READY row as a DRAFT / NEEDS_REVIEW
// product. Nothing is ever published and prices are never copied to Onespot prices. Red Rooster is the default source.
// Importing PowerTRONIC listings needs --conditions=react-server (their listing engine is marked "server-only").
// Refuses non-localhost databases unless --allow-remote is passed. Never import "server-only" modules here.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { databaseOptions } from "../src/lib/db-connection";
import { applyFuelxResearch, type ResearchFile } from "../src/services/admin/catalogue/ecu-research";
import { FUELX } from "../src/lib/ecu/families";
import { evaluateRecord } from "../src/services/admin/catalogue/evaluate";
import { importAllReady } from "../src/services/admin/catalogue/import";
import { getSourceDef } from "../src/services/admin/catalogue/sources";
import { loadSourceFile, syncFromExtract } from "../src/services/admin/catalogue/sync";

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith("--")) throw new Error(`${name} needs a value`);
  return v;
};

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const { hostname } = new URL(url);
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname) && !args.includes("--allow-remote")) {
  console.error(`Refusing to run against remote database host "${hostname}". Pass --allow-remote if this is intended.`);
  process.exit(2);
}
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(url)) });

async function main() {
  const research = option("--fuelx-research");
  if (research) {
    const dryRun = args.includes("--dry-run");
    const r = await applyFuelxResearch(db, JSON.parse(readFileSync(resolve(process.cwd(), research), "utf8")) as ResearchFile, { dryRun });
    console.log(`FuelX research → ${new URL(url!).host}${dryRun ? " (DRY RUN, nothing written)" : ""}`, r);
    return;
  }
  const def = getSourceDef(option("--source"));
  const file = option("--file") ?? join(process.cwd(), def.file);
  console.log(`Catalogue sync: ${def.name} → ${new URL(url!).host}`);

  if (args.includes("--dry-run")) {
    const records = await loadSourceFile(file);
    const source = (await db.catalogueSource.findUnique({ where: { key: def.key } })) ?? { imagesAuthorized: def.initialAuthorization.images, descriptionsAuthorized: def.initialAuthorization.descriptions };
    const counts: Record<string, number> = {};
    for (const r of records) {
      const s = evaluateRecord(r, source).status;
      counts[s] = (counts[s] ?? 0) + 1;
    }
    console.log(`DRY RUN, nothing written. ${records.length} records; status before duplicate checks:`, counts);
    return;
  }

  const sync = await syncFromExtract(db, file, null, def.key);
  console.log(`Synced ${sync.total} products: ${sync.created} new, ${sync.updated} updated, ${sync.conflicts} conflicts, ${sync.duplicates} possible duplicates.`);
  console.log("Status counts:", sync.byStatus);
  if (sync.links) {
    const { priceDifferences, ...links } = sync.links;
    console.log("Match with existing records:", links);
    for (const p of priceDifferences) console.log(`  PRICE ${p.ref}: official ₹${p.official}, recorded ₹${p.recorded} — ${p.title}`);
  }

  if (args.includes("--import-ready")) {
    const only = option("--only");
    if (only && (def.kind !== "ECU" || !["fuelx", "powertronic"].includes(only))) throw new Error("--only takes fuelx or powertronic, with --source race-dynamics");
    const types = only === "fuelx" ? [...FUELX.lines] : only === "powertronic" ? ["POWERTRONIC_ECU"] : undefined;
    const r = await importAllReady(db, null, def.key, types);
    console.log(
      `Imported ${r.imported} (skipped ${r.skipped}, failed ${r.failed}): ${r.variants} variants, ${r.images} images, ${r.fitment} fitment rows, ${r.motorcyclesCreatedInactive} motorcycles created inactive.`,
    );
    for (const e of r.errors.slice(0, 20)) console.log(`  FAILED ${e.title}: ${e.error}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());