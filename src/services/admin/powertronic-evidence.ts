// Evidence backfill: turns the reviewed official-site research (data/powertronic-generation-research.json) and the PDF
// provenance of each fitment into FitmentEvidence rows, then checks which "verified" generations those rows support.
// It only ever lowers a status; nothing is promoted. No "server-only": run from scripts/powertronic/import.ts.
import { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { classifyOfficialUrl, provenGenerations, type EvidenceKind } from "../../lib/ecu/evidence";
import { appendEvidenceNote, EVIDENCE_NOTE_PREFIX, formatZodIssues } from "../../validations/powertronic-matching";
import { finishBatch, startBatch, writeLogs } from "./catalogue/logs";
import { enforcePublishRules, familyProductId, type AutoUnpublished } from "./powertronic-gate";
import { errorText } from "./error-text";

const researchSchema = z.object({
  generatedAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Not a date"),
  rows: z.array(
    z.object({
      ref: z.string().min(1),
      evidence: z.array(z.object({ url: z.string().url(), quote: z.string().nullish(), generation: z.enum(["V3", "V4"]), source: z.string(), years: z.string().nullish() })),
    }),
  ),
});

/**
 * Kind of a research item. The address decides; the item's own description of where it was found must agree, otherwise
 * the item is only UNVERIFIED.
 */
export function evidenceKind(url: string, source: string): EvidenceKind {
  const kind = classifyOfficialUrl(url);
  const described: EvidenceKind | null = /calibration map|\bmaps? (page|file)/i.test(source)
    ? "CALIBRATION_MAP"
    : /installation manual/i.test(source)
      ? "INSTALLATION_MANUAL"
      : /store product|product page/i.test(source)
        ? "PRODUCT_PAGE"
        : null;
  return kind === described ? kind : "UNVERIFIED";
}

export const MAP_ONLY_V3_NOTE = `${EVIDENCE_NOTE_PREFIX} only an official V3 calibration map names this bike. A map does not prove that a V3 kit fits it, so the manufacturer has to confirm the generation.`;
export const MULTIPLE_MAP_ONLY_V3_NOTE = `${EVIDENCE_NOTE_PREFIX} the V3 side rests on an official calibration map only, with no V3 manual or product page. Confirm V3 with the manufacturer before selling it for this bike.`;

export type EvidenceBackfillReport = {
  batchId: string | null;
  dryRun: boolean;
  total: number;
  evidenceCreated: number;
  evidenceUnchanged: number;
  byKind: Record<string, number>;
  /** V3 verified on maps alone → needs manufacturer confirmation */
  downgraded: string[];
  /** MULTIPLE_VERSIONS rows that got the "V3 is map-only" note */
  noted: string[];
  /** verified rows whose stored evidence does not prove the generation, left as they are for an admin */
  attention: { ref: string; reason: string }[];
  skippedEdited: string[];
  unmatched: string[];
  autoUnpublished: AutoUnpublished[];
  errors: { ref: string; error: string }[];
};

type NewEvidence = Omit<Prisma.FitmentEvidenceCreateManyInput, "fitmentId">;
const identity = (e: { kind: string; url?: string | null; generation?: string | null; quote?: string | null }) => JSON.stringify([e.kind, e.url ?? null, e.generation ?? null, e.quote ?? null]);

/** Idempotent: existing evidence rows are recognised and never changed or removed. Admin-edited fitments are skipped. */
export async function backfillPowertronicEvidence(db: PrismaClient, file: unknown, opts: { dryRun?: boolean; userId?: string | null } = {}): Promise<EvidenceBackfillReport> {
  const dry = !!opts.dryRun;
  const userId = opts.userId ?? null;
  const parsed = researchSchema.safeParse(file);
  if (!parsed.success) throw new Error(`Research file is invalid:\n  ${formatZodIssues(parsed.error).join("\n  ")}`);
  const checkedAt = new Date(parsed.data.generatedAt);
  const research = new Map(parsed.data.rows.map((r) => [r.ref, r.evidence]));

  const productId = await familyProductId(db);
  const fitments = await db.performanceFitment.findMany({ where: { productId }, include: { evidence: true } });
  fitments.sort((a, b) => (a.ref ?? "").localeCompare(b.ref ?? ""));
  const known = new Set(fitments.map((f) => f.ref));

  const report: EvidenceBackfillReport = {
    batchId: null, dryRun: dry, total: fitments.length, evidenceCreated: 0, evidenceUnchanged: 0, byKind: {}, downgraded: [], noted: [], attention: [], skippedEdited: [],
    unmatched: [...research.keys()].filter((ref) => !known.has(ref)), autoUnpublished: [], errors: [],
  };
  type Work = { id: string; updatedAt: Date; ref: string; create: NewEvidence[]; data: { generationStatus?: "NEEDS_MANUFACTURER_CONFIRMATION"; generationNotes?: string }; before: { generationStatus: string; generationNotes: string | null } };
  const work: Work[] = [];

  for (const f of fitments) {
    const ref = f.ref ?? f.id;
    if (f.onespotEditedAt) {
      report.skippedEdited.push(ref);
      continue;
    }
    const wanted: NewEvidence[] = (research.get(ref) ?? []).map((e) => ({ kind: evidenceKind(e.url, e.source), url: e.url, title: e.source, quote: e.quote ?? null, generation: e.generation, yearsText: e.years ?? null, checkedAt }));
    if (f.pdfFile) {
      wanted.push({
        kind: "OWNER_PDF",
        url: null,
        title: `${f.pdfFile}${f.pdfPage ? `, page ${f.pdfPage}` : ""}`,
        quote: [f.pdfManufacturerText, f.pdfModelText, f.pdfYearText].filter(Boolean).join(" | ") || null,
        generation: null,
        yearsText: f.pdfYearText,
        checkedAt: f.priceExtractedAt ?? checkedAt,
      });
    }
    const have = new Set(f.evidence.map(identity));
    const create = wanted.filter((e) => !have.has(identity(e)) && !!have.add(identity(e)));
    report.evidenceUnchanged += wanted.length - create.length;
    for (const e of create) report.byKind[e.kind] = (report.byKind[e.kind] ?? 0) + 1;

    const all = [...f.evidence, ...create].map((e) => ({ kind: e.kind, url: e.url, generation: e.generation }));
    const proven = provenGenerations(all);
    const v3 = all.filter((e) => e.generation === "V3");
    const v3MapOnly = v3.length > 0 && v3.every((e) => e.kind === "CALIBRATION_MAP");
    const data: Work["data"] = {};
    if (f.generationStatus === "V3_VERIFIED" && v3MapOnly) {
      data.generationStatus = "NEEDS_MANUFACTURER_CONFIRMATION";
      data.generationNotes = appendEvidenceNote(f.generationNotes, MAP_ONLY_V3_NOTE);
      report.downgraded.push(ref);
    } else if (f.generationStatus === "MULTIPLE_VERSIONS" && v3MapOnly) {
      const notes = appendEvidenceNote(f.generationNotes, MULTIPLE_MAP_ONLY_V3_NOTE);
      if (notes !== f.generationNotes) {
        data.generationNotes = notes;
        report.noted.push(ref);
      }
    }
    if (!data.generationStatus) {
      if (f.generationStatus === "V3_VERIFIED" && !proven.V3) report.attention.push({ ref, reason: "V3 verified without a manual or product page" });
      if ((f.generationStatus === "V4_VERIFIED" || f.generationStatus === "MULTIPLE_VERSIONS") && !proven.V4) report.attention.push({ ref, reason: `${f.generationStatus}: no V4 manual or product page` });
    }
    if (create.length || Object.keys(data).length) work.push({ id: f.id, updatedAt: f.updatedAt, ref, create, data, before: { generationStatus: f.generationStatus, generationNotes: f.generationNotes } });
  }

  if (dry) {
    report.evidenceCreated = work.reduce((n, w) => n + w.create.length, 0);
    return report;
  }
  if (!work.length) return report;

  const batch = await startBatch(db, "POWERTRONIC_IMPORT", { userId, total: fitments.length, notes: `PowerTRONIC evidence backfill (research of ${parsed.data.generatedAt})` });
  report.batchId = batch.id;
  const note = "Evidence check: a calibration map alone does not prove an ECU generation";
  for (const w of work) {
    try {
      await db.$transaction(async (tx) => {
        if (Object.keys(w.data).length) {
          const { count } = await tx.performanceFitment.updateMany({ where: { id: w.id, onespotEditedAt: null, updatedAt: w.updatedAt }, data: w.data });
          if (count !== 1) throw new Error("Changed in the admin while this was running — not touched, run it again");
          await tx.performanceFitmentChange.createMany({
            data: (["generationStatus", "generationNotes"] as const).flatMap((field) =>
              w.data[field] === undefined ? [] : [{ fitmentId: w.id, field, oldValue: w.before[field], newValue: w.data[field], note, batchId: batch.id, userId }],
            ),
          });
        }
        if (w.create.length) await tx.fitmentEvidence.createMany({ data: w.create.map((e) => ({ ...e, fitmentId: w.id })) });
        if (w.data.generationStatus) report.autoUnpublished.push(...(await enforcePublishRules(tx, [w.id], { userId, note: "evidence check", batchId: batch.id })));
      });
      report.evidenceCreated += w.create.length;
    } catch (e) {
      report.errors.push({ ref: w.ref, error: errorText(e) });
    }
  }
  await writeLogs(db, [
    ...report.errors.map((e) => ({ level: "ERROR" as const, action: "EVIDENCE_BACKFILL", message: `${e.ref}: ${e.error}`, productId, userId, batchId: batch.id })),
    {
      action: "EVIDENCE_BACKFILL",
      message: `Evidence backfill: ${report.evidenceCreated} evidence rows created, ${report.downgraded.length} V3 records back to needs confirmation, ${report.noted.length} notes added, ${report.errors.length} errors`,
      data: report,
      productId,
      userId,
      batchId: batch.id,
    },
  ]);
  await finishBatch(db, batch.id, { succeeded: report.total - report.errors.length, failed: report.errors.length, total: report.total });
  return report;
}
