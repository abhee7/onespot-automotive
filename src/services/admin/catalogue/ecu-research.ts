// Applies the reviewed FuelX research file (data/fuelx-research.json) after the catalogue import:
//  1. official installation manuals become evidence on the matching fitment (only when the manual names that variant);
//  2. motorcycles named ONLY in a manual (all of FuelX Pro, which the store no longer lists) are recorded as
//     "needs verification", hidden from customers and without a listing, so an admin can confirm them with Race Dynamics.
// Idempotent. Rows edited by an admin are never changed.
import type { PrismaClient } from "../../../generated/prisma/client";
import { isOfficialPage } from "../../../lib/ecu/evidence";
import { FUELX, LINES, type FuelxLine } from "../../../lib/ecu/families";
import { fitmentKey } from "../../../lib/powertronic/years";
import { ensureEcuCategory } from "../ecu-category";
import { ensureFuelxFamilies, makerResolver } from "./ecu-import";
import { finishBatch, startBatch, writeLogs } from "./logs";

type ResearchManual = { title: string; url: string; yearText: string | null; namesThisVariant: boolean };
export type ResearchFitment = {
  ref: string;
  product: FuelxLine;
  manufacturer: string;
  modelText: string;
  yearText: string | null;
  yearFrom: number | null;
  yearTo: number | null;
  evidenceUrl: string;
  evidenceQuote: string | null;
  notes: string | null;
  storeListing: { id: number } | null;
  manuals: ResearchManual[];
};
export type ResearchFile = { researchedAt: string; fitments: ResearchFitment[] };
export type ResearchReport = { batchId: string | null; manualsAttached: number; notesAdded: number; manualOnlyCreated: number; unchanged: number; missing: string[] };

/** "2018-2023" gives those years; nothing is filled in for "2023+", "All" or mixed text. */
export function printedYears(r: Pick<ResearchFitment, "yearFrom" | "yearTo">): number[] {
  const { yearFrom: a, yearTo: b } = r;
  return a && b && b >= a && b - a < 40 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [];
}

export async function applyFuelxResearch(db: PrismaClient, file: ResearchFile, o: { dryRun?: boolean; userId?: string | null } = {}): Promise<ResearchReport> {
  const checkedAt = new Date(file.researchedAt);
  if (Number.isNaN(checkedAt.getTime()) || !Array.isArray(file.fitments)) throw new Error("Not a FuelX research file");
  const userId = o.userId ?? null;
  const rows = await db.performanceFitment.findMany({
    where: { productLine: { in: [...FUELX.lines] } },
    select: { id: true, ref: true, adminNotes: true, onespotEditedAt: true, evidence: { select: { url: true } } },
  });
  const byRef = new Map(rows.map((r) => [r.ref, r]));
  const report: ResearchReport = { batchId: null, manualsAttached: 0, notesAdded: 0, manualOnlyCreated: 0, unchanged: 0, missing: [] };
  const batch = o.dryRun ? null : await startBatch(db, "FUELX_EVIDENCE", { userId, total: file.fitments.length, notes: "Official FuelX manuals and manual-only motorcycles" });
  report.batchId = batch?.id ?? null;
  const category = o.dryRun ? null : await ensureEcuCategory(db);
  const families = category ? await ensureFuelxFamilies(db, category.id) : null;
  const makers = await makerResolver(db);

  for (const r of file.fitments) {
    const prefix = LINES[r.product].refPrefix;
    if (r.storeListing) {
      const row = byRef.get(`${prefix}${r.storeListing.id}`);
      if (!row) {
        report.missing.push(`${prefix}${r.storeListing.id}`);
        continue;
      }
      const have = new Set(row.evidence.map((e) => e.url));
      const manuals = row.onespotEditedAt ? [] : r.manuals.filter((m) => m.namesThisVariant && isOfficialPage(m.url) && !have.has(m.url));
      const note = !row.onespotEditedAt && !row.adminNotes && r.notes ? r.notes : null;
      if (!manuals.length && !note) {
        report.unchanged++;
        continue;
      }
      report.manualsAttached += manuals.length;
      if (note) report.notesAdded++;
      if (!batch) continue;
      await db.$transaction(async (tx) => {
        if (manuals.length) {
          await tx.fitmentEvidence.createMany({
            data: manuals.map((m) => ({ fitmentId: row.id, kind: "INSTALLATION_MANUAL" as const, url: m.url, title: m.title, yearsText: m.yearText, checkedAt, checkedById: userId })),
          });
          await tx.performanceFitmentChange.create({
            data: { fitmentId: row.id, field: "evidence", newValue: manuals.map((m) => m.title).join("; "), note: "Official installation manual attached", batchId: batch.id, userId },
          });
        }
        if (note) await tx.performanceFitment.update({ where: { id: row.id }, data: { adminNotes: note } });
      });
      continue;
    }

    const ref = `${prefix}M${r.ref.replace(/\D/g, "")}`;
    if (byRef.has(ref)) {
      report.unchanged++;
      continue;
    }
    report.manualOnlyCreated++;
    if (!batch || !families) continue;
    const maker = await makers.resolve(r.manufacturer);
    const yearLabel = r.yearText?.trim() || "Not specified";
    await db.performanceFitment.create({
      data: {
        ref,
        productLine: r.product,
        modelName: r.modelText,
        yearLabel,
        yearFrom: r.yearFrom,
        yearTo: r.yearTo,
        years: printedYears(r),
        status: "NEEDS_VERIFICATION",
        isActive: false, // hidden until an admin confirms it with the manufacturer
        sourceType: "OFFICIAL_WEBSITE",
        sourceRef: `Official installation manual: ${r.evidenceQuote ?? r.modelText}`,
        sourceUrl: r.evidenceUrl,
        adminNotes: r.notes,
        dedupeKey: fitmentKey(maker.slug, r.modelText, null, yearLabel),
        productId: families[r.product],
        manufacturerId: maker.id,
        evidence: { create: { kind: "INSTALLATION_MANUAL", url: r.evidenceUrl, title: r.evidenceQuote, quote: r.evidenceQuote, yearsText: r.yearText, checkedAt, checkedById: userId } },
        history: {
          create: { field: "created", newValue: `${ref}: ${r.manufacturer} ${r.modelText} (${yearLabel})`, note: "Named in an official manual only; no product is listed for it on the official store", batchId: batch.id, userId },
        },
      },
    });
  }
  if (batch) {
    await writeLogs(db, [
      {
        action: "FUELX_EVIDENCE",
        message: `${report.manualsAttached} manuals attached, ${report.manualOnlyCreated} manual-only motorcycles recorded (hidden), ${report.unchanged} unchanged, ${report.missing.length} not found`,
        data: report,
        userId,
        batchId: batch.id,
      },
    ]);
    await finishBatch(db, batch.id, { succeeded: file.fitments.length - report.missing.length, failed: report.missing.length, total: file.fitments.length });
  }
  return report;
}
