// PowerTRONIC import CLI.
//   npx tsx scripts/powertronic/import.ts [--dry-run] [--allow-remote]
//       [--file data/powertronic-compatibility.json] [--links data/powertronic-motorcycle-links.json]
//   npx tsx scripts/powertronic/import.ts --apply-official data/powertronic-official-verification.json [--dry-run]
//   npx tsx scripts/powertronic/import.ts --backfill-evidence [data/powertronic-generation-research.json] [--dry-run]
//   npx tsx --conditions=react-server scripts/powertronic/import.ts --sync-listings [--dry-run]
//   npx tsx --conditions=react-server scripts/powertronic/import.ts --apply-pdf data/powertronic-2026-products.json [--dry-run]
//   npx tsx --conditions=react-server scripts/powertronic/import.ts --apply-matching data/powertronic-2026-matching.json [--dry-run]
//
// Default: ensures the Race Dynamics brand / category / products, then imports the source dataset as
// NEEDS_VERIFICATION fitment rows (idempotent). --apply-official runs ONLY the reviewed official-verification step.
// --sync-listings creates / refreshes one DRAFT listing product per fitment; --apply-pdf records the 2026 PDF provenance;
// --apply-matching applies the official-site matching (ECU generation, official URL, MRP check).
// --backfill-evidence stores the official-site research and the PDF provenance as evidence rows and returns V3 records that
// rest on calibration maps alone to "needs manufacturer confirmation" (it never promotes a record).
// Refuses non-localhost databases unless --allow-remote is passed.
//
// The listing / PDF / matching engine lives in a "server-only" module (src/services/admin/powertronic-listings.ts) shared
// with the admin; "--conditions=react-server" makes that marker resolve to its empty build. The default import,
// --apply-official and --backfill-evidence do not need it.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { databaseOptions } from "../../src/lib/db-connection";
import {
  applyOfficialVerification,
  ensurePowertronicCatalog,
  importDataset,
  type MotorcycleLink,
  type OfficialVerificationFile,
  type PowertronicDataset,
} from "../../src/services/admin/powertronic-import";
import { backfillPowertronicEvidence } from "../../src/services/admin/powertronic-evidence";
import type { AutoUnpublished } from "../../src/services/admin/powertronic-gate";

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
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(url)) });

async function loadListingsEngine() {
  try {
    return await import("../../src/services/admin/powertronic-listings");
  } catch (e) {
    if (e instanceof Error && /Client Component|Server Component|server-only/.test(e.message)) {
      throw new Error("Run this step with the react-server condition: npx tsx --conditions=react-server scripts/powertronic/import.ts …");
    }
    throw e;
  }
}

function printUnpublished(list: AutoUnpublished[]) {
  for (const u of list) console.log(`  UNPUBLISHED ${u.label}: ${u.reason}`);
}

async function main() {
  const dryRun = flag("--dry-run");
  const officialFile = flag("--apply-official") ? option("--apply-official") : undefined;
  const pdfFile = flag("--apply-pdf") ? option("--apply-pdf") : undefined;
  const matchingFile = flag("--apply-matching") ? option("--apply-matching") : undefined;
  const syncListings = flag("--sync-listings");
  const backfill = flag("--backfill-evidence");
  const modes = [officialFile, pdfFile, matchingFile, syncListings || undefined, backfill || undefined].filter(Boolean).length;
  if (modes > 1) throw new Error("Use only one of --apply-official, --apply-pdf, --apply-matching, --sync-listings, --backfill-evidence per run");
  console.log(`PowerTRONIC import → ${new URL(url!).host}${isLocal ? " (local)" : " (REMOTE)"}${dryRun ? " — DRY RUN, nothing is written" : ""}`);
  const verb = dryRun ? "would be " : "";

  if (backfill) {
    const next = args[args.indexOf("--backfill-evidence") + 1];
    const path = next && !next.startsWith("--") ? next : join("data", "powertronic-generation-research.json");
    const r = await backfillPowertronicEvidence(db, readJson<unknown>(path), { dryRun });
    console.log(`Evidence (${path}): ${r.total} fitments — ${r.evidenceCreated} evidence rows ${verb}created, ${r.evidenceUnchanged} already stored, ${r.skippedEdited.length} fitments skipped (admin-edited), ${r.errors.length} errors.`);
    console.log("  new rows by kind:", r.byKind);
    console.log(`  V3 verified on maps only, ${verb}returned to needs manufacturer confirmation: ${r.downgraded.join(", ") || "none"}`);
    console.log(`  multiple versions with a map-only V3 side, note ${verb}added: ${r.noted.length}`);
    for (const a of r.attention) console.log(`  CHECK ${a.ref}: ${a.reason}`);
    if (r.unmatched.length) console.log(`  UNMATCHED ${r.unmatched.join(", ")}`);
    printUnpublished(r.autoUnpublished);
    for (const e of r.errors) console.log(`  ERROR ${e.ref}: ${e.error}`);
    if (r.batchId) console.log(`  batch ${r.batchId}`);
    console.log("  Run --sync-listings next so listing names / specs follow the generation.");
    if (r.errors.length) process.exitCode = 1;
    return;
  }

  if (syncListings) {
    const { syncPowertronicListings } = await loadListingsEngine();
    const r = await syncPowertronicListings(db, { dryRun });
    console.log(
      `Listings: ${r.total} fitments — ${r.created} ${verb}created, ${r.updated} ${verb}updated, ${r.unchanged} unchanged, ${r.skippedEdited} skipped (admin-edited), ${r.errors.length} errors.`,
    );
    console.log(`  compatibility rows: ${r.compatibilityCreated} ${verb}created, ${r.compatibilityUpdated} ${verb}updated, ${r.compatibilityRemoved} ${verb}removed`);
    for (const e of r.errors) console.log(`  ERROR ${e.ref ?? "?"}: ${e.error}`);
    if (r.batchId) console.log(`  batch ${r.batchId}`);
    if (r.errors.length) process.exitCode = 1;
    return;
  }

  if (pdfFile) {
    const { applyPowertronicPdfProvenance } = await loadListingsEngine();
    const r = await applyPowertronicPdfProvenance(db, readJson<unknown>(pdfFile), { dryRun });
    console.log(
      `PDF provenance (${pdfFile}): ${r.total} rows — ${r.updated} ${verb}updated, ${r.unchanged} unchanged, ${r.skippedEdited} skipped (admin-edited), ${r.unmatched.length} unmatched, ${r.errors.length} errors.`,
    );
    console.log(`  MRP mismatches (reported, NOT written): ${r.mrpMismatches.length}`);
    for (const m of r.mrpMismatches) console.log(`    ${m.ref}: PDF ${m.pdfMrp ?? "none"} vs stored ${m.referenceMrp ?? "none"}`);
    for (const u of r.unmatched) console.log(`  UNMATCHED ${u}`);
    const refs = new Set(r.printedTextDifferences.map((d) => d.ref));
    console.log(`  printed text differs from display fields: ${r.printedTextDifferences.length} differences on ${refs.size} fitments (display fields NOT changed)`);
    if (flag("--verbose")) for (const d of r.printedTextDifferences) console.log(`    ${d.ref} ${d.field}: printed ${JSON.stringify(d.printed)} vs stored ${JSON.stringify(d.stored)}`);
    for (const e of r.errors) console.log(`  ERROR ${e.ref ?? "?"}: ${e.error}`);
    if (r.batchId) console.log(`  batch ${r.batchId}`);
    if (r.errors.length) process.exitCode = 1;
    return;
  }

  if (matchingFile) {
    const { applyPowertronicMatching } = await loadListingsEngine();
    const r = await applyPowertronicMatching(db, readJson<unknown>(matchingFile), { dryRun });
    console.log(
      `Official matching (${matchingFile}): ${r.total} rows — ${r.updated} ${verb}updated (${r.fieldChanges} field changes), ${r.unchanged} unchanged, ${r.skippedEdited} skipped (admin-edited), ${r.errors.length} errors.`,
    );
    if (r.heldBack.length) console.log(`  kept unconfirmed, only calibration maps cited: ${r.heldBack.join(", ")}`);
    printUnpublished(r.autoUnpublished);
    for (const e of r.errors) console.log(`  ERROR ${e.ref ?? "?"}: ${e.error}`);
    if (r.batchId) console.log(`  batch ${r.batchId}`);
    console.log("  Run --sync-listings next so listing names / specs pick up verified generations.");
    if (r.errors.length) process.exitCode = 1;
    return;
  }

  if (officialFile) {
    const file = readJson<OfficialVerificationFile>(officialFile);
    const r = await applyOfficialVerification(db, file, { dryRun });
    console.log(
      `Official verification (${officialFile}): ${r.total} matches — ${r.updated} ${dryRun ? "would update" : "updated"}, ${r.unchanged} unchanged, ${r.skippedEdited} skipped (admin-edited), ${r.failed.length} failed.`,
    );
    console.log(`  newly verified: ${r.verified}, marked not currently supported: ${r.markedUnsupported}; by result:`, r.byResult);
    printUnpublished(r.autoUnpublished);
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
  console.log(
    `Fitments: ${r.total} records — ${r.created} ${verb}created, ${r.updated} ${verb}updated, ${r.unchanged} unchanged, ${r.skippedEdited} skipped (admin-edited), ${r.failed.length} failed.`,
  );
  console.log(`  manufacturers ${dryRun ? "to create" : "created"}: ${r.manufacturers.created.length ? r.manufacturers.created.join(", ") : "none"}`);
  console.log(`  manufacturers reused: ${r.manufacturers.reused.map((m) => (m.as.startsWith(m.name + " (") ? m.name : `${m.name} → ${m.as}`)).join(", ")}`);
  console.log(`  linked to Shop-by-Bike motorcycles: ${r.linkedToMotorcycles}; duplicate-candidate pairs flagged: ${r.duplicateCandidatePairs}`);
  printUnpublished(r.autoUnpublished);
  for (const w of r.warnings) console.log(`  WARN ${w}`);
  for (const f of r.failed) console.log(`  FAILED ${f.ref ?? f.line}: ${f.error}`);
  if (r.batchId) console.log(`  batch ${r.batchId}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
