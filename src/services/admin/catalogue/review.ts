// Admin review operations: duplicate resolution, source authorisation, fitment verification.
import type { PrismaClient } from "../../../generated/prisma/client";
import { writeLog } from "./logs";
import { FUELX } from "../../../lib/ecu/families";
import { evaluateRecord } from "./evaluate";
import { getSourceDef } from "./sources";
import { reevaluateStaged } from "./sync";
import { SOURCE_KEY, type Db, type SourceRecord } from "./types";

export type ResolveAction = "link" | "import_as_new" | "skip";
export type SimpleResult = { ok: true; message: string } | { ok: false; error: string };

export async function resolveDuplicate(db: PrismaClient, stagedId: string, action: ResolveAction, userId?: string | null): Promise<SimpleResult> {
  const staged = await db.sourceProduct.findUnique({ where: { id: stagedId }, include: { source: true } });
  if (!staged) return { ok: false, error: "Staged product not found." };
  if (staged.status === "IMPORTED" || staged.status === "PUBLISHED") return { ok: false, error: "Already imported." };
  const flags = staged.reviewFlags.filter((f) => f !== "possible_duplicate");
  const isEcu = getSourceDef(staged.source.key).kind === "ECU";

  if (action === "skip") {
    await db.sourceProduct.update({ where: { id: stagedId }, data: { status: "ARCHIVED", reviewFlags: flags } });
    await writeLog(db, { action: "MATCH", message: "Duplicate resolved: skipped (staged row archived)", sourceProductId: stagedId, userId });
    return { ok: true, message: "Skipped." };
  }

  if (action === "import_as_new") {
    const rec = staged.data as unknown as SourceRecord;
    const ev = evaluateRecord(rec, staged.source, [...flags, "duplicate_resolved"]);
    await db.sourceProduct.update({
      where: { id: stagedId },
      data: { duplicateOfId: null, reviewFlags: [...new Set([...flags, "duplicate_resolved"])], status: ev.status },
    });
    await writeLog(db, { action: "MATCH", message: `Duplicate resolved: import as a new product (now ${ev.status})`, sourceProductId: stagedId, userId });
    return { ok: true, message: `Will be imported as a new product (${ev.status}).` };
  }

  // link
  if (!staged.duplicateOfId) return { ok: false, error: "No duplicate product to link to." };
  const product = await db.product.findUnique({ where: { id: staged.duplicateOfId }, include: { sourceRecord: { select: { id: true } } } });
  if (!product) return { ok: false, error: "The matching product no longer exists." };
  if (product.sourceRecord && product.sourceRecord.id !== stagedId) return { ok: false, error: "That product is already linked to another staged row." };
  const rec = staged.data as unknown as SourceRecord;
  await db.$transaction(async (tx) => {
    // provenance only: Onespot fields (name, description, price...) are never touched
    await tx.product.update({
      where: { id: product.id },
      data: {
        sourceName: product.sourceName ?? staged.source.name,
        sourceUrl: product.sourceUrl ?? staged.sourceUrl,
        sourceProductId: product.sourceProductId ?? staged.sourceProductId,
        sourceDescriptionHtml: product.sourceDescriptionHtml ?? rec.sourceDescriptionHtml ?? null,
        sourcePrice: product.sourcePrice ?? staged.sourcePriceMin,
        sourceCurrency: product.sourceCurrency ?? "INR",
        sourceExtractedAt: product.sourceExtractedAt ?? staged.extractedAt,
      },
    });
    await tx.sourceProduct.update({
      where: { id: stagedId },
      data: { productId: product.id, status: "IMPORTED", importedAt: new Date(), duplicateOfId: null, reviewFlags: [...new Set([...flags, "duplicate_resolved"])] },
    });
    if (isEcu) await tx.performanceFitment.updateMany({ where: { listingProductId: product.id, sourceRecordId: null }, data: { sourceRecordId: stagedId } });
  });
  await writeLog(db, { action: "MATCH", message: "Duplicate resolved: linked to existing product (source provenance filled where empty)", productId: product.id, sourceProductId: stagedId, userId });
  return { ok: true, message: "Linked to the existing product." };
}

export type AuthorizationInput = { sourceKey?: string; imagesAuthorized?: boolean; descriptionsAuthorized?: boolean; note?: string | null };

/** ADMIN-only (enforced by the action). Logs every change; re-evaluates staged rows and imported image permissions. */
export async function updateAuthorization(db: PrismaClient, input: AuthorizationInput, userId: string): Promise<SimpleResult> {
  const source = await db.catalogueSource.findUnique({ where: { key: input.sourceKey ?? SOURCE_KEY } });
  if (!source) return { ok: false, error: "Catalogue source is not registered yet — run a sync first." };
  const next = {
    imagesAuthorized: input.imagesAuthorized ?? source.imagesAuthorized,
    descriptionsAuthorized: input.descriptionsAuthorized ?? source.descriptionsAuthorized,
  };
  const note = input.note !== undefined ? input.note : source.authorizationNote;
  const changed = next.imagesAuthorized !== source.imagesAuthorized || next.descriptionsAuthorized !== source.descriptionsAuthorized || note !== source.authorizationNote;
  if (!changed) return { ok: true, message: "No change." };

  await db.$transaction(async (tx) => {
    await tx.catalogueSource.update({
      where: { id: source.id },
      data: { ...next, authorizationNote: note, authorizedAt: next.imagesAuthorized || next.descriptionsAuthorized ? new Date() : null, authorizedById: userId },
    });
    if (next.imagesAuthorized !== source.imagesAuthorized) {
      // PowerTRONIC photos have their own permission workflow (admin > PowerTRONIC images); this switch covers FuelX only
      const ecuOnly = getSourceDef(source.key).kind === "ECU" ? { powertronicListing: { productLine: { in: [...FUELX.lines] } } } : {};
      const pids = { product: { sourceRecord: { sourceId: source.id }, ...ecuOnly } };
      if (next.imagesAuthorized) await tx.productImage.updateMany({ where: { ...pids, permission: "AWAITING_PERMISSION" }, data: { permission: "AUTHORIZED" } });
      else await tx.productImage.updateMany({ where: { ...pids, permission: "AUTHORIZED" }, data: { permission: "AWAITING_PERMISSION" } });
    }
  });
  const moved = await reevaluateStaged(db, source.id);
  await writeLog(db, {
    level: next.imagesAuthorized && next.descriptionsAuthorized ? "INFO" : "WARN",
    action: "AUTHORIZATION",
    message: `Authorisation changed: images ${source.imagesAuthorized}->${next.imagesAuthorized}, descriptions ${source.descriptionsAuthorized}->${next.descriptionsAuthorized}; ${moved} staged rows re-evaluated`,
    data: { before: { imagesAuthorized: source.imagesAuthorized, descriptionsAuthorized: source.descriptionsAuthorized, note: source.authorizationNote }, after: { ...next, note } },
    userId,
  });
  return { ok: true, message: `Authorisation updated; ${moved} staged rows re-evaluated.` };
}

export async function setFitmentVerified(db: Db, compatibilityId: string, verified: boolean, userId: string): Promise<SimpleResult> {
  const c = await db.compatibility.findUnique({ where: { id: compatibilityId }, include: { motorcycle: { include: { brand: true } } } });
  if (!c) return { ok: false, error: "Fitment row not found." };
  if (c.verified === verified) return { ok: true, message: "No change." };
  await db.compatibility.update({ where: { id: compatibilityId }, data: { verified } });
  await writeLog(db, {
    action: "FITMENT",
    message: `Fitment ${verified ? "verified" : "unverified"} by admin: ${c.motorcycle.brand.name} ${c.motorcycle.model}`,
    productId: c.productId,
    userId,
  });
  return { ok: true, message: verified ? "Fitment verified." : "Fitment marked unverified." };
}
