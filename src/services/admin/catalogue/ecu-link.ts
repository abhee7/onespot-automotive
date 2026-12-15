// Connects official PowerTRONIC records to the fitments and listings Onespot already has, BEFORE anything is imported.
// Without this step every existing listing would be created a second time. Nothing on a product is changed here:
// no price, name, status, slug or description.
import type { PrismaClient } from "../../../generated/prisma/client";
import { POWERTRONIC } from "../../../lib/powertronic/constants";
import { normalizeModel } from "../../../lib/powertronic/years";
import { evaluateEcuRecord, isEcuRecord, LINK_CHECKED } from "./ecu-map";
import { writeLogs, type LogInput } from "./logs";
import type { SourceRecord } from "./types";

export const LINK_FLAGS = [LINK_CHECKED, "linked_existing_listing", "covered_by_fitments"] as const;

export type LinkReport = {
  checked: number;
  linkedListings: number;
  linkedAccessories: number;
  coveredByFitments: number;
  possibleDuplicates: number;
  newKits: number;
  alreadyLinked: number;
  priceDifferences: { ref: string | null; title: string; official: number; recorded: number }[];
};

export const normaliseUrl = (u: string) => u.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();

/** "Svartpilen/Vitpilen 401" -> svartpilen401, vitpilen401. "Duke/RC 125" -> duke125, rc125. */
export function modelAlternatives(model: string): string[] {
  const parts = model.split("/").map((p) => p.trim()).filter(Boolean);
  const tail = /(\d{2,4}\s*\w*)$/.exec(parts[parts.length - 1] ?? "")?.[1] ?? "";
  return [...new Set(parts.map((p) => normalizeModel(/\d{2,4}/.test(p) ? p : `${p} ${tail}`)).filter(Boolean))];
}

/** Same motorcycle family by name: equal, or one name contains the other (4+ characters, so "R1" never matches "R125"). */
export function modelsOverlap(a: string, b: string): boolean {
  return modelAlternatives(a).some((x) => modelAlternatives(b).some((y) => x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))));
}

export async function linkOfficialRecords(db: PrismaClient, sourceId: string, o: { dryRun?: boolean; userId?: string | null; batchId?: string | null } = {}): Promise<LinkReport> {
  const [staged, fitments, accessories, makers] = await Promise.all([
    db.sourceProduct.findMany({ where: { sourceId, status: { notIn: ["ARCHIVED"] } }, orderBy: { sourceProductId: "asc" } }),
    db.performanceFitment.findMany({
      where: { productLine: "POWERTRONIC" },
      select: { id: true, ref: true, modelName: true, years: true, officialProductUrl: true, generationSourceUrls: true, listingProductId: true, sourceRecordId: true, referenceMrp: true, officialMrp: true, manufacturer: { select: { slug: true } } },
    }),
    db.product.findMany({ where: { sku: { in: POWERTRONIC.accessories.map((a) => a.sku) } }, select: { id: true, sku: true, sourceRecord: { select: { id: true } } } }),
    db.motorcycleBrand.findMany({ select: { slug: true } }),
  ]);
  const makerSlugs = new Set(makers.map((m) => m.slug));
  const byUrl = new Map<string, typeof fitments>();
  const cited = new Map<string, typeof fitments>();
  for (const f of fitments) {
    if (f.officialProductUrl) byUrl.set(normaliseUrl(f.officialProductUrl), [...(byUrl.get(normaliseUrl(f.officialProductUrl)) ?? []), f]);
    for (const u of new Set(f.generationSourceUrls.filter((x) => /\/product\//.test(x)).map(normaliseUrl))) cited.set(u, [...(cited.get(u) ?? []), f]);
  }

  const report: LinkReport = { checked: 0, linkedListings: 0, linkedAccessories: 0, coveredByFitments: 0, possibleDuplicates: 0, newKits: 0, alreadyLinked: 0, priceDifferences: [] };
  const logs: LogInput[] = [];
  const log = (stagedId: string, message: string, level: LogInput["level"] = "INFO", productId: string | null = null) =>
    logs.push({ level, action: "MATCH", message, sourceProductId: stagedId, productId, userId: o.userId, batchId: o.batchId });

  for (const row of staged) {
    const rec = row.data as unknown as SourceRecord;
    if (!isEcuRecord(rec)) continue;
    const family = rec.fitment.family;
    const isKit = family === "POWERTRONIC_ECU";
    if (!isKit && family !== "QUICKSHIFTER" && family !== "MAP_SWITCH") continue;
    report.checked++;
    if (row.productId) {
      report.alreadyLinked++;
      continue;
    }
    const baseFlags = row.reviewFlags.filter((f) => !(LINK_FLAGS as readonly string[]).includes(f) && f !== "possible_duplicate");
    const set = async (data: Parameters<typeof db.sourceProduct.update>[0]["data"], fitmentIds: string[] = []) => {
      if (o.dryRun) return;
      await db.$transaction(async (tx) => {
        await tx.sourceProduct.update({ where: { id: row.id }, data });
        if (fitmentIds.length) await tx.performanceFitment.updateMany({ where: { id: { in: fitmentIds }, sourceRecordId: null }, data: { sourceRecordId: row.id } });
      });
    };

    if (!isKit) {
      const sku = family === "QUICKSHIFTER" ? "RD-PT-QUICKSHIFTER" : "RD-PT-MAP-SWITCH";
      const acc = accessories.find((a) => a.sku === sku);
      if (acc && !acc.sourceRecord) {
        await set({ productId: acc.id, status: "IMPORTED", importedAt: new Date(), reviewFlags: [...baseFlags, LINK_CHECKED, "linked_existing_listing"], duplicateOfId: null });
        log(row.id, `Linked to the existing accessory ${sku}; the product was not changed`, "INFO", acc.id);
        report.linkedAccessories++;
      }
      continue;
    }

    const url = normaliseUrl(row.sourceUrl);
    const direct = byUrl.get(url) ?? [];
    for (const f of direct) {
      const recorded = f.officialMrp ?? f.referenceMrp;
      if (row.sourcePriceMin && recorded && recorded !== row.sourcePriceMin) report.priceDifferences.push({ ref: f.ref, title: row.title, official: row.sourcePriceMin, recorded });
    }
    if (direct.length === 1 && direct[0].listingProductId) {
      await set({ productId: direct[0].listingProductId, status: "IMPORTED", importedAt: new Date(), reviewFlags: [...baseFlags, LINK_CHECKED, "linked_existing_listing"], duplicateOfId: null }, [direct[0].id]);
      log(row.id, `Linked to the existing listing of ${direct[0].ref}; the product was not changed`, "INFO", direct[0].listingProductId);
      report.linkedListings++;
      continue;
    }
    const covering = direct.length ? direct : (cited.get(url) ?? []);
    if (covering.length) {
      await set({ status: "ARCHIVED", reviewFlags: [...baseFlags, LINK_CHECKED, "covered_by_fitments"], duplicateOfId: null }, direct.map((f) => f.id));
      log(row.id, `Already covered by existing records ${covering.map((f) => f.ref).join(", ")}; not imported again`);
      report.coveredByFitments++;
      continue;
    }

    const slug = rec.fitment.manufacturerSlug === "bmw" && makerSlugs.has("bmw-motorrad") ? "bmw-motorrad" : rec.fitment.manufacturerSlug;
    const near = fitments.filter((f) => f.manufacturer.slug === slug && modelsOverlap(rec.fitment.model ?? "", f.modelName) && (f.years.length === 0 || f.years.some((y) => rec.fitment.years.includes(y))));
    if (near.length && !row.reviewFlags.includes("duplicate_resolved")) {
      await set({ status: "NEEDS_REVIEW", duplicateOfId: near.find((f) => f.listingProductId)?.listingProductId ?? null, reviewFlags: [...baseFlags, "possible_duplicate"] });
      log(row.id, `May describe the same motorcycle as ${near.map((f) => `${f.ref} ${f.modelName}`).join(", ")}; an admin decides`, "WARN");
      report.possibleDuplicates++;
      continue;
    }
    await set({ status: evaluateEcuRecord(rec, { linkChecked: true }).status, duplicateOfId: null, reviewFlags: [...baseFlags, LINK_CHECKED] });
    report.newKits++;
  }
  if (!o.dryRun) await writeLogs(db, logs);
  return report;
}