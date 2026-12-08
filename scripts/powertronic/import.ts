// PowerTRONIC import CLI.
//   npx tsx scripts/powertronic/import.ts [--dry-run] [--allow-remote]
//       [--file data/powertronic-compatibility.json] [--links data/powertronic-motorcycle-links.json]
//   npx tsx scripts/powertronic/import.ts --apply-official data/powertronic-official-verification.json [--dry-run]
//
// Default: ensures the Race Dynamics brand / category / products, then imports the source dataset as
// NEEDS_VERIFICATION fitment rows (idempotent). --apply-official runs ONLY the reviewed official-verification step.
// Refuses non-localhost databases unless --allow-remote is passed. Never import "server-only" modules here.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import {
  applyOfficialVerification,
  ensurePowertronicCatalog,
  importDataset,
  type MotorcycleLink,
  type OfficialVerificationFile,
  type PowertronicDataset,
} from "../../src/services/admin/powertronic-import";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith("--")) throw new Error(`${name} needs a file path`);
  return v;
};
const readJson = <T,>(path: string): T => JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8").replace(/^﻿/, "")) as T;

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const host = new URL(url).hostname;
const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
if (!isLocal && !flag("--allow-remote")) {
  console.error(`Refusing to run against remote database host "${host}". Pass --allow-remote if this is intended.`);
  process.exit(2);
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function main() {
  const dryRun = flag("--dry-run");
  const officialFile = flag("--apply-official") ? option("--apply-official") : undefined;
  console.log(`PowerTRONIC import → ${new URL(url!).host}${isLocal ? " (local)" : " (REMOTE)"}${dryRun ? " — DRY RUN, nothing is written" : ""}`);

  if (officialFile) {
    const file = readJson<OfficialVerificationFile>(officialFile);
    const r = await applyOfficialVerification(db, file, { dryRun });
    console.log(
      `Official verification (${officialFile}): ${r.total} matches — ${r.updated} ${dryRun ? "would update" : "updated"}, ${r.unchanged} unchanged, ${r.skippedEdited} skipped (admin-edited), ${r.failed.length} failed.`,
    );
    console.log(`  newly verified: ${r.verified}, marked not currently supported: ${r.markedUnsupported}; by result:`, r.byResult);
    for (const f of r.failed) console.log(`  FAILED ${f.ref ?? ""}: ${f.error}`);
    if (r.batchId) console.log(`  batch ${r.batchId}`);
    return;
  }

  const datasetPath = option("--file") ?? join("data", "powertronic-compatibility.json");
  const linksPath = option("--links") ?? join("data", "powertronic-motorcycle-links.json");
  const dataset = readJson<PowertronicDataset>(datasetPath);
  const links = readJson<MotorcycleLink[]>(linksPath);
  console.log(`Dataset ${datasetPath}: ${dataset.records.length} records; links ${linksPath}: ${links.length}`);

  const catalog = await ensurePowertronicCatalog(db, { dryRun, dataset });
  if (catalog.created.length) for (const c of catalog.created) console.log(`  ${dryRun ? "would create" : "created"} ${c}`);
  else console.log("  catalogue rows already exist (brand, category, products)");

  const r = await importDataset(db, dataset, { dryRun, links, catalog });
  const verb = dryRun ? "would be " : "";
  console.log(
    `Fitments: ${r.total} records — ${r.created} ${verb}created, ${r.updated} ${verb}updated, ${r.unchanged} unchanged, ${r.skippedEdited} skipped (admin-edited), ${r.failed.length} failed.`,
  );
  console.log(`  manufacturers ${dryRun ? "to create" : "created"}: ${r.manufacturers.created.length ? r.manufacturers.created.join(", ") : "none"}`);
  console.log(`  manufacturers reused: ${r.manufacturers.reused.map((m) => (m.as.startsWith(m.name + " (") ? m.name : `${m.name} → ${m.as}`)).join(", ")}`);
  console.log(`  linked to Shop-by-Bike motorcycles: ${r.linkedToMotorcycles}; duplicate-candidate pairs flagged: ${r.duplicateCandidatePairs}`);
  for (const w of r.warnings) console.log(`  WARN ${w}`);
  for (const f of r.failed) console.log(`  FAILED ${f.ref ?? f.line}: ${f.error}`);
  if (r.batchId) console.log(`  batch ${r.batchId}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
