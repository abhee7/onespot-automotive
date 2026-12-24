// PowerTRONIC official-image manifest import CLI.
//   npx tsx --conditions=react-server scripts/powertronic/import-images.ts [--file data/powertronic-images.json] [--dry-run] [--allow-remote]
//
// Adds / refreshes image records for RD-POWERTRONIC-ECU, RD-PT-MAP-SWITCH and RD-PT-QUICKSHIFTER. Every new image is
// AWAITING_PERMISSION (never public); nothing is downloaded or uploaded here — uploads happen from the admin after
// an admin records the permission evidence.
// Refuses non-localhost databases unless --allow-remote is passed.
//
// The import engine lives in a "server-only" module (src/services/admin/powertronic-images.ts) shared with the admin.
// "--conditions=react-server" makes that marker resolve to its empty build; without it the import fails with a hint.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { databaseOptions } from "../../src/lib/db-connection";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith("--")) throw new Error(`${name} needs a file path`);
  return v;
};

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const host = new URL(url).hostname;
const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
if (!isLocal && !flag("--allow-remote")) {
  console.error(`Refusing to run against remote database host "${host}". Pass --allow-remote if this is intended.`);
  process.exit(2);
}
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(url)) });

async function loadEngine() {
  try {
    return await import("../../src/services/admin/powertronic-images");
  } catch (e) {
    if (e instanceof Error && /Client Component|Server Component/.test(e.message)) {
      throw new Error("Run this script with the react-server condition: npx tsx --conditions=react-server scripts/powertronic/import-images.ts …");
    }
    throw e;
  }
}

async function main() {
  const dryRun = flag("--dry-run");
  const file = option("--file") ?? join("data", "powertronic-images.json");
  console.log(`PowerTRONIC image import → ${new URL(url!).host}${isLocal ? " (local)" : " (REMOTE)"}${dryRun ? " — DRY RUN, nothing is written" : ""}`);

  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8").replace(/^﻿/, ""));
  } catch (e) {
    throw new Error(`Cannot read manifest ${file}: ${e instanceof Error ? e.message : String(e)}`);
  }
  const count = Array.isArray((manifest as { images?: unknown })?.images) ? (manifest as { images: unknown[] }).images.length : 0;
  console.log(`Manifest ${file}: ${count} image entries`);

  const { importPowertronicImageManifest } = await loadEngine();
  const r = await importPowertronicImageManifest(db, manifest, { dryRun });
  if (!r.ok) {
    console.error(`FAILED: ${r.error}`);
    process.exitCode = 1;
    return;
  }
  const verb = dryRun ? "would be " : "";
  console.log(`Images: ${r.created} ${verb}created (AWAITING_PERMISSION), ${r.updated} ${verb}updated, ${r.skipped} skipped (unchanged or already authorised/uploaded).`);
  for (const w of r.warnings) console.log(`  WARN ${w}`);
  if (r.batchId) console.log(`  batch ${r.batchId}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
